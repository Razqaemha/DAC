const { createApp, ref, computed, onMounted, onUnmounted } = Vue;

createApp({
    setup() {
        // --- AUTH STATE ---
        const isAuthenticated = ref(false);
        const loginForm = ref({ id: '', password: '' });
        const loginError = ref(false);

        // --- DATA STATE ---
        const incidents = ref([]);
        const filter = ref('All');
        const searchQuery = ref('');

        // --- UPLOAD STATE ---
        const isUploading = ref(false);
        const uploadProgress = ref(0);

        // --- DETAIL MODAL STATE ---
        const selectedIncident = ref(null);

        // --- AUTH LOGIC ---
        const handleLogin = () => {
            if (loginForm.value.id === 'admin' && loginForm.value.password === 'dhl2026') {
                isAuthenticated.value = true;
                loginError.value = false;

                localStorage.setItem('dhl_admin_token', 'authenticated_session_2026');
                resetTimer(); 
            } else {
                loginError.value = true;
            }
        };

        const logout = () => {
            isAuthenticated.value = false;
            loginForm.value = { id: '', password: '' };

            localStorage.removeItem('dhl_admin_token');
            clearTimeout(logoutTimer); 
        };

        // --- INACTIVITY TIMER ---
        const inactivityLimit = 5 * 60 * 1000; 
        let logoutTimer;

        const resetTimer = () => {
            if (!isAuthenticated.value) return; 
            
            if (document.hidden || !document.hasFocus() || isUploading.value) {
                return; 
            }
            
            clearTimeout(logoutTimer);
            logoutTimer = setTimeout(() => {
                // DOUBLE CHECK: Make sure focus wasn't just regained after a long file search
                if (document.hasFocus() && !isUploading.value) {
                    alert("Session expired due to inactivity. Logging out for security.");
                    logout();
                }
            }, inactivityLimit);
        };

        // --- REAL DATA FETCHING (From SQLite via Backend) ---
        const fetchData = async () => {
            try {
                const response = await fetch('http://localhost:3000/api/incidents');
                if (!response.ok) throw new Error("Database endpoint unreachable");
                
                const data = await response.json();
                // Map database underscore fields to match your frontend table keys
                incidents.value = data.map(item => ({
                    ShipmentID: item.shipment_id,
                    Summary: item.summary,
                    Priority: item.priority,
                    Department: item.department,
                    FullText: item.full_text,
                    Timestamp: item.created_at
                }));
            } catch (e) { 
                console.error("Backend offline or connection refused...", e); 
            }
        };

        // --- REAL BATCH FILE UPLOAD (To Node.js /uploads folder) ---
        const handleFileUpload = async (event) => {
            const files = event.target.files;
            if (files.length === 0) return;

            isUploading.value = true;
            uploadProgress.value = 20; // Visual start indicator

            // Use FormData object to package binary files over HTTP requests
            const formData = new FormData();
            for (let i = 0; i < files.length; i++) {
                formData.append('files', files[i]);
            }

            try {
                uploadProgress.value = 50; // Progress indicator midpoint

                const response = await fetch('http://localhost:3000/api/upload-batch', {
                    method: 'POST',
                    body: formData // Sends multi-part boundary stream natively
                });

                if (!response.ok) throw new Error("Upload processing failure");
                
                uploadProgress.value = 100;
                setTimeout(() => {
                    isUploading.value = false;
                    alert(`Successfully uploaded ${files.length} raw logs to server folder. UiPath notified.`);
                    fetchData(); // Instantly pull empty state or latest records
                }, 800);

            } catch (error) {
                console.error("Upload process encountered a fault:", error);
                alert("Network error: Failed to drop files onto backend server.");
                isUploading.value = false;
            }
        };

        // --- DETAIL MODAL CONTROLS ---
        const openDetails = (incident) => { selectedIncident.value = incident; };
        const closeDetails = () => { selectedIncident.value = null; };

        // --- COMPUTED PROPERTIES ---
        const filteredIncidents = computed(() => {
            return incidents.value.filter(item => {
                const matchesFilter = filter.value === 'All' || item.Department === filter.value;
                const matchesSearch = 
                    (item.ShipmentID && item.ShipmentID.toLowerCase().includes(searchQuery.value.toLowerCase())) ||
                    (item.Summary && item.Summary.toLowerCase().includes(searchQuery.value.toLowerCase()));
                return matchesFilter && matchesSearch;
            });
        });

        const highPriorityCount = computed(() => {
            return filteredIncidents.value.filter(i => i.Priority === 'High').length;
        });

        // --- LIFECYCLE HOOKS ---
        onMounted(() => {
            const savedToken = localStorage.getItem('dhl_admin_token');
                if (savedToken === 'authenticated_session_2026') {
                    isAuthenticated.value = true;
                }

            window.addEventListener('mousemove', resetTimer);
            window.addEventListener('keypress', resetTimer);
            window.addEventListener('click', resetTimer);
            window.addEventListener('focus', resetTimer);
            
            fetchData();
            const syncInterval = setInterval(fetchData, 3000); 

            onUnmounted(() => {
                window.removeEventListener('mousemove', resetTimer);
                window.removeEventListener('keypress', resetTimer);
                window.removeEventListener('click', resetTimer);
                clearInterval(syncInterval);
            });
        });

        return {
            isAuthenticated, loginForm, loginError, handleLogin, logout,
            incidents, filter, searchQuery, filteredIncidents, highPriorityCount,
            isUploading, uploadProgress, handleFileUpload,
            selectedIncident, openDetails, closeDetails
        };
    }
}).mount('#app');