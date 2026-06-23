const express = require('express');
const cors = require('cors');
const multer = require('multer');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;

// --- MIDDLEWARE ---
app.use(cors()); // Allows your Vue app to communicate with this backend safely
app.use(express.json()); // Parses incoming JSON payloads

// --- ENVIRONMENT SETUP ---
const UPLOAD_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR); // Automatically creates the folder your RPA robot monitors
}

// --- DATABASE SETUP (SQLite) ---
const db = new sqlite3.Database('./dhl_rpa_portal.db', (err) => {
    if (err) console.error("Database connection failed:", err.message);
    else console.log("Connected to the SQLite database.");
});

// Create the incidents schema table if it doesn't exist
db.serialize(() => {
    db.run(`
        CREATE TABLE IF NOT EXISTS incidents (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            shipment_id TEXT,
            summary TEXT,
            priority TEXT,
            department TEXT,
            full_text TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);
});

// --- BASIC HEALTH CHECK ROUTE ---
app.get('/', (req, res) => {
    res.send("DHL APSSC Hub RPA Backend API is running successfully.");
});

// Configure how Multer stores uploaded files
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, UPLOAD_DIR); // Save files directly into the /uploads folder
    },
    filename: (req, file, cb) => {
        // Keep the original filename so it matches your case study files (e.g., complaint_urgent_016.txt)
        cb(null, file.originalname); 
    }
});

const upload = multer({ storage: storage });

const { exec } = require('child_process'); // Native tool to run terminal commands

// THE UPGRADED API ROUTE: Receives files, saves them, then wakes up UiPath
app.post('/api/upload-batch', upload.array('files'), (req, res) => {
    if (!req.files || req.files.length === 0) {
        return res.status(400).json({ error: "No files were uploaded." });
    }
    
    console.log(`[Frontend] Successfully saved ${req.files.length} raw files to /uploads.`);


    const uipathProjectPath = `"D:/Sem6_Web Technology/UiPath/DAC/DHL_RPA/Main.xaml"`;
    
    const uiRobotPath = `"C:/Program Files/UiPathPlatform/Studio/26.0.195-cloud.23460/UiRobot.exe"`;

    const uipathPackagePath = `"D:/Sem6_Web Technology/DAC/DHL_RPA/DHL_RPA.1.0.1.nupkg"`;

    const executeCommand = `${uiRobotPath} execute --file ${uipathPackagePath}`;

    console.log(`[RPA Automation] Triggering local UiPath execution thread...`);

    // 4. Fire and forget: Execute the terminal command asynchronously 
    exec(executeCommand, (error, stdout, stderr) => {
        if (error) {
            console.error(`[RPA Error] Failed to kick off robot engine:`, error.message);
            return;
        }
        console.log(`[RPA Sync] UiPath Robot completed execution successfully.`);
    });

    // We respond immediately to the frontend so the UI progress bar wraps up smoothly
    res.json({ 
        message: `Successfully uploaded ${req.files.length} raw files. Local RPA processing triggered dynamically.`,
        files: req.files.map(f => f.originalname)
    });
});

// THE API ROUTE: Accepts structured JSON from UiPath and saves it to the SQLite database
app.post('/api/incidents', (req, res) => {
    const { shipment_id, summary, priority, department, full_text } = req.body;

    // Validation: Ensure the robot is sending at least the bare minimum data
    if (!summary || !full_text) {
        return res.status(400).json({ error: "Missing required payload tracking properties." });
    }

    const query = `
        INSERT INTO incidents (shipment_id, summary, priority, department, full_text)
        VALUES (?, ?, ?, ?, ?)
    `;

    // Execute the SQL statement safely using parameterized queries (prevents SQL injection)
    db.run(query, [shipment_id, summary, priority, department, full_text], function(err) {
        if (err) {
            console.error("[Database Error] Failed to insert RPA data:", err.message);
            return res.status(500).json({ error: "Internal database write error." });
        }
        
        console.log(`[RPA Sync] Successfully inserted Incident ID: ${this.lastID} for Shipment: ${shipment_id || 'N/A'}`);
        res.status(201).json({ 
            message: "Incident successfully logged into database.",
            id: this.lastID 
        });
    });
});

// THE API ROUTE: Fetches all records from the database ordered by newest first
app.get('/api/incidents', (req, res) => {
    const query = `SELECT * FROM incidents ORDER BY created_at DESC`;

    db.all(query, [], (err, rows) => {
        if (err) {
            console.error("[Database Error] Failed to read logs:", err.message);
            return res.status(500).json({ error: "Internal database read error." });
        }
        res.json(rows); // Sends the clean array back to Vue
    });
});

app.listen(PORT, () => {
    console.log(`Backend server actively listening at http://localhost:${PORT}`);
});