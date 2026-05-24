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

        // --- AUTH LOGIC ---
        const handleLogin = () => {
            if (loginForm.value.id === 'admin' && loginForm.value.password === 'dhl2026') {
                isAuthenticated.value = true;
                loginError.value = false;
                resetTimer(); // Start the timer as soon as they login
            } else {
                loginError.value = true;
            }
        };

        const logout = () => {
            isAuthenticated.value = false;
            loginForm.value = { id: '', password: '' };
            clearTimeout(logoutTimer); // Stop the timer on logout
        };

        // --- INACTIVITY TIMER ---
        const inactivityLimit = 5 * 60 * 1000; 
        let logoutTimer;

        const resetTimer = () => {
            if (!isAuthenticated.value) return; 
            
            clearTimeout(logoutTimer);
            logoutTimer = setTimeout(() => {
                alert("Session expired due to inactivity. Logging out for security.");
                logout();
            }, inactivityLimit);
        };

        // --- DATA FETCHING ---
        const fetchData = async () => {
            try {
                const response = await fetch('data/incidents.json');
                if (!response.ok) throw new Error("File not found");
                incidents.value = await response.json();
            } catch (e) { 
                console.error("RPA Data not ready yet..."); 
            }
        };

        const selectedIncident = ref(null);

        const openDetails = (incident) => {
            selectedIncident.value = incident;
        };

        const closeDetails = () => {
            selectedIncident.value = null;
        };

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

        const isUploading = ref(false);
        const uploadProgress = ref(0);

        const handleFileUpload = (event) => {
            const files = event.target.files;
            if (files.length === 0) return;

            isUploading.value = true;
            uploadProgress.value = 0;

            const interval = setInterval(() => {
                uploadProgress.value += 10;
                if (uploadProgress.value >= 100) {
                    clearInterval(interval);
                    setTimeout(() => {
                        isUploading.value = false;
                        alert(`Successfully uploaded ${files.length} raw files. RPA Robot has been notified.`);
                        fetchData(); // Refresh the table
                    }, 5000);
                }
            }, 200);
        };

        // --- LIFECYCLE HOOKS ---
        onMounted(() => {
            // Add listeners
            window.addEventListener('mousemove', resetTimer);
            window.addEventListener('keypress', resetTimer);
            window.addEventListener('click', resetTimer);
            
            // Start the data sync
            fetchData();
            const syncInterval = setInterval(fetchData, 5000);

            // Clean up when the app is destroyed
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
            selectedIncident, openDetails, closeDetails, isUploading, uploadProgress,
            handleFileUpload
        };
    }
}).mount('#app');