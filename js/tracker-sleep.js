// --- LIFEHUB CORE: SLEEP TRACKER (ISOLATED MODE) ---

(function() { // <--- SAM'S EDIT: START OF SAFETY BUBBLE

    // 1. CONFIGURATION
    // We can keep the name generic inside this bubble, it won't leak out.
    const config = { 
      apiKey: "AIzaSyABhqON4h0GHjFbZaDT1ysSprmpdczyC6I",
      authDomain: "lifehub-cae1d.firebaseapp.com",
      databaseURL: "https://lifehub-cae1d-default-rtdb.asia-southeast1.firebasedatabase.app",
      projectId: "lifehub-cae1d",
      storageBucket: "lifehub-cae1d.firebasestorage.app",
      messagingSenderId: "471522181748",
      appId: "1:471522181748:web:6861392a45fbbbec8dc721",
      measurementId: "G-2R3WDZNXKG"
    };

    // 2. INITIALIZATION
    // We use a unique name "SleepApp" so it doesn't clash with the Transaction Viewer's app
    let app;
    try {
        app = firebase.app("SleepApp");
    } catch (e) {
        app = firebase.initializeApp(config, "SleepApp");
    }
    const db = firebase.database(app);

    // Local settings
    const factorsData = ["Caffeine", "Alcohol", "Deadline", "Sickness", "Late Workout", "Events", "FLO"];
    let selectedFactors = [];
    const SLEEP_GOAL_HOURS = 8; 

    // --- DOM LOADED ---
    document.addEventListener('DOMContentLoaded', () => {
        // Set Date Input to Today
        const dateInput = document.getElementById('logDate');
        if(dateInput) dateInput.value = new Date().toISOString().split('T')[0];

        // Render Factors
        const factorContainer = document.getElementById('factorsList');
        if(factorContainer) {
            factorContainer.innerHTML = ''; 
            factorsData.forEach(factor => {
                const chip = document.createElement('div');
                chip.className = 'chip';
                chip.innerText = factor;
                chip.onclick = () => toggleFactor(chip, factor);
                factorContainer.appendChild(chip);
            });
        }

        // Listeners for Time Calculation
        const bed = document.getElementById('bedtime');
        const wake = document.getElementById('waketime');
        const qual = document.getElementById('quality');

        if(bed) bed.addEventListener('change', calculateDuration);
        if(wake) wake.addEventListener('change', calculateDuration);
        
        // Listener for Range
        if(qual) {
            qual.addEventListener('input', (e) => {
                document.getElementById('qualityVal').innerText = e.target.value;
            });
        }

        // Load Data from Firebase
        initHistoryListener();
        initAutoSave();
    });


    // --- HELPER FUNCTIONS ---

    function toggleFactor(element, factor) {
        element.classList.toggle('selected');
        if (selectedFactors.includes(factor)) {
            selectedFactors = selectedFactors.filter(f => f !== factor);
        } else {
            selectedFactors.push(factor);
        }
    }

    function calculateDuration() {
        const bedVal = document.getElementById('bedtime').value;
        const wakeVal = document.getElementById('waketime').value;

        if (bedVal && wakeVal) {
            let bedDate = new Date(`2000-01-01T${bedVal}:00`);
            let wakeDate = new Date(`2000-01-01T${wakeVal}:00`);

            if (wakeDate < bedDate) {
                wakeDate.setDate(wakeDate.getDate() + 1);
            }

            const diffMs = wakeDate - bedDate;
            const diffHrs = Math.floor(diffMs / 3600000);
            const diffMins = Math.round(((diffMs % 3600000) / 60000));

            const display = document.getElementById('durationResult');
            if(display) display.innerText = `${diffHrs} hr ${diffMins} min`;
            
            return diffHrs + (diffMins / 60); 
        }
        return 0;
    }

    // --- SAVE LOGIC (WITH PRESTIGE) ---
    // We attach this to 'window' so the HTML button can still see it outside the bubble
    window.saveSleepLog = function() {
        const durationText = document.getElementById('durationResult').innerText;
        const durationHrs = calculateDuration(); 
        const targetDate = document.getElementById('logDate').value; 

        if (!targetDate) {
            alert("Please select a date.");
            return;
        }

        const logsRef = db.ref('sleep_logs');
        
        // Read DB first
        logsRef.once('value').then((snapshot) => {
            const data = snapshot.val();
            let logs = data ? Object.values(data) : [];
            
            // 1. SECURITY CHECK
            const existingEntry = logs.find(l => l.date === targetDate);

            if (existingEntry) {
                alert("⛔ ACCESS DENIED ⛔\n\nDaily Sleep Protocol already executed.\nThe registry is sealed for " + targetDate + ".");
                return; 
            }

            // 2. CALCULATE PRESTIGE
            let prestigeEarned = 0;
            let details = ""; 
            
            // Base Pay Logic
            if (durationHrs < 4.0) {
                prestigeEarned = -2000;
                details = `Severe Sleep Debt (${durationHrs.toFixed(1)} hrs)`;
            }
            else if (durationHrs < 6.0) {
                prestigeEarned = 500;
                details = `${durationHrs.toFixed(1)} hrs of Sleep (Low)`;
            }
            else if (durationHrs <= 8.5) {
                prestigeEarned = 3500; 
                details = `${durationHrs.toFixed(1)} hrs of Sleep (Optimal)`;
            }
            else if (durationHrs <= 9.5) {
                prestigeEarned = 2500;
                details = `${durationHrs.toFixed(1)} hrs of Sleep (Extended)`;
            }
            else {
                prestigeEarned = 1000; 
                details = `${durationHrs.toFixed(1)} hrs of Sleep (Overslept)`;
            }

            // Streak Logic
            logs.sort((a, b) => new Date(b.date) - new Date(a.date));

            let streak = 0;
            let checkDate = new Date(targetDate);
            checkDate.setDate(checkDate.getDate() - 1); 

            for (let i = 0; i < 35; i++) { 
                const dateStr = checkDate.toISOString().split('T')[0];
                const hasLog = logs.find(l => l.date === dateStr);
                if (hasLog) {
                    streak++;
                    checkDate.setDate(checkDate.getDate() - 1);
                } else { break; }
            }
            const currentStreak = streak + 1; 

            // Apply Bonuses
            if (currentStreak === 3) {
                prestigeEarned += 2000;
                details += ` + 3 Day Streak!`;
            }
            if (currentStreak === 7) {
                prestigeEarned += 10000;
                details += ` + 7 Day Streak!`;
            }
            if (currentStreak === 30) {
                prestigeEarned += 50000;
                details += ` + 30 Day Streak!`;
            }

            // 3. CONSTRUCT THE LOG
            const log = {
                date: targetDate,
                bedtime: document.getElementById('bedtime').value,
                waketime: document.getElementById('waketime').value,
                duration: durationText,
                durationHrsVal: durationHrs,
                quality: document.getElementById('quality').value,
                feeling: document.getElementById('sleepFeeling').value,
                factors: selectedFactors,
                prestigeValue: prestigeEarned
            };

            // 4. SAVE TO DB
            db.ref('sleep_logs/' + targetDate).set(log)
                .then(() => {
                    console.log("New Entry Sealed.");
                    
                    let msg = `Sleep Log Sealed.\n${details}\nPrestige: ${prestigeEarned}`;
                    alert(msg);

                    clearDraft();
                    updateBank(prestigeEarned, details);
                })
                .catch((error) => {
                    console.error("Error saving data: ", error);
                    alert("Error saving to cloud.");
                });
        });
    }


    function updateBank(amount, customDescription) {
        const balanceRef = db.ref('prestige_system/balance');
        const netWorthRef = db.ref('prestige_system/net_worth');

        if (amount === 0) return;

        balanceRef.transaction((current) => (current || 0) + amount);
        
        if (amount > 0) {
            netWorthRef.transaction((current) => (current || 0) + amount);
        }
        
        const txRef = db.ref('prestige_system/transactions');
        txRef.push({
            amount: amount,
            description: customDescription || (amount > 0 ? "Sleep Protocol" : "Sleep Penalty"),
            source: "SLEEP TRACKER",
            timestamp: firebase.database.ServerValue.TIMESTAMP
        });
    }


    // --- FIREBASE LOAD LOGIC (HISTORY & CHARTS) ---
    // SAM'S NOTE: Renamed this to avoid clashing with the Alexa listener
    function initHistoryListener() {
        const logsRef = db.ref('sleep_logs');
        
        logsRef.on('value', (snapshot) => {
            const data = snapshot.val();
            let logs = [];
            
            if (data) {
                logs = Object.values(data);
                logs.sort((a, b) => new Date(a.date) - new Date(b.date));
            }

            renderChart(logs);
            renderHistory(logs);
            calculateDebt(logs);
            
            window.currentLogs = logs; 
        });
    }

    // --- STATS & VISUALIZATION ---

    function calculateDebt(logs) {
        const recentLogs = logs.slice(-7);
        let totalSleep = 0;
        
        recentLogs.forEach(log => {
            let val = log.durationHrsVal || 0;
            totalSleep += val;
        });

        const expectedSleep = recentLogs.length * SLEEP_GOAL_HOURS;
        const debt = expectedSleep - totalSleep;

        const debtDisplay = document.getElementById('sleepDebtDisplay');
        if(debtDisplay) {
            if (debt > 0) {
                debtDisplay.innerText = `-${debt.toFixed(1)} hrs`;
                debtDisplay.style.color = "#d9534f"; 
            } else {
                debtDisplay.innerText = `+${Math.abs(debt).toFixed(1)} hrs`;
                debtDisplay.style.color = "#5cb85c"; 
            }
        }
    }

    function renderChart(logs) {
        const chartContainer = document.getElementById('sleepChart');
        if(!chartContainer) return;
        chartContainer.innerHTML = ''; 
        
        const recentLogs = logs.slice(-7);
        let totalHrs = 0;

        recentLogs.forEach(log => {
            let hours = log.durationHrsVal || 0;
            totalHrs += hours;

            const barGroup = document.createElement('div');
            barGroup.className = 'chart-bar-group';
            const heightPercentage = Math.min((hours / 12) * 100, 100);
            const dateLabel = log.date ? log.date.slice(5) : '--';

            barGroup.innerHTML = `
                <div class="bar" style="height: ${heightPercentage}%;" title="${hours.toFixed(1)} hrs"></div>
                <div class="bar-label">${dateLabel}</div>
            `;
            chartContainer.appendChild(barGroup);
        });

        const avgDisplay = document.getElementById('avgSleep');
        if (avgDisplay) {
            if (recentLogs.length > 0) {
                const avg = (totalHrs / recentLogs.length).toFixed(1);
                avgDisplay.innerText = avg;
            } else {
                avgDisplay.innerText = "--";
            }
        }
    }

    function renderHistory(logs) {
        const listContainer = document.getElementById('logHistory');
        if(!listContainer) return;
        listContainer.innerHTML = '';
        
        logs.slice().reverse().slice(0, 3).forEach(log => {
            const item = createHistoryItem(log);
            listContainer.appendChild(item);
        });
    }

    function createHistoryItem(log) {
        const item = document.createElement('div');
        item.className = 'history-item';
        
        const feel = log.feeling || 'Deep';
        const dur = log.duration || (log.durationHrs + ' hr');
        const score = log.quality ? log.quality + '/10' : '-'; 
        const timeStamp = `${log.bedtime} - ${log.waketime}`;
        
        let factorsHtml = '';
        if (log.factors && log.factors.length > 0) {
            factorsHtml = `
                <div class="history-factors">
                    ${log.factors.map(f => `<span class="mini-tag">${f}</span>`).join('')}
                </div>
            `;
        }

        item.innerHTML = `
            <div class="history-main-row">
                <div style="display:flex; flex-direction:column; align-items:flex-start;">
                    <span class="history-date">${log.date}</span>
                    <span style="font-size:9px; color:#8b857e; margin-top:2px; letter-spacing:1px; opacity:0.8;">${timeStamp}</span>
                </div>

                <span class="history-dur">${dur}</span>
                
                <div style="display: flex; gap: 5px;">
                    <span class="quality-tag" style="background:rgba(255,255,255,0.6); font-weight:600;">${score}</span>
                    <span class="quality-tag">${feel}</span>
                </div>
            </div>
            ${factorsHtml}
        `;
        return item;
    }

    // --- HISTORY VAULT LOGIC ---
    window.openHistoryModal = function() {
        const modal = document.getElementById('historyModal');
        const container = document.getElementById('fullHistoryList');
        
        let logs = window.currentLogs || [];
        container.innerHTML = '';

        logs.slice().reverse().forEach(log => {
            const item = createHistoryItem(log);
            container.appendChild(item);
        });

        modal.classList.add('active');
    }

    window.closeHistoryModal = function() {
        const modal = document.getElementById('historyModal');
        if(modal) modal.classList.remove('active');
    }

    const modal = document.getElementById('historyModal');
    if(modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                window.closeHistoryModal();
            }
        });
    }

    // ==========================================
    // 🚀 ALEXA REAL-TIME LISTENER (FINALIZED)
    // ==========================================
    // SAM'S NOTE: This runs automatically to listen for Alexa
    const alexaRef = db.ref('alexa_updates');

    alexaRef.on('value', (snapshot) => {
        const data = snapshot.val();
        if (!data) return; 

        console.log("⚡ Alexa Command Received:", data);

        // 1. BEDTIME COMMAND
        if (data.action === 'set_bedtime' && data.value) {
            document.getElementById('bedtime').value = data.value;
        }

        // 2. WAKE UP COMMAND
        if (data.action === 'set_waketime' && data.value) {
            document.getElementById('waketime').value = data.value;
            calculateDuration(); 
        }

        // 3. QUALITY RATING
        if (data.quality_score) {
            document.getElementById('quality').value = data.quality_score;
            document.getElementById('qualityVal').innerText = data.quality_score;
        }

        // 4. FEELING SELECTION
        if (data.feeling_status) {
            const dropdown = document.getElementById('sleepFeeling');
            if(dropdown) {
                dropdown.value = data.feeling_status;
                dropdown.style.borderColor = "#3e3831";
                setTimeout(() => dropdown.style.borderColor = "rgba(255,255,255,0.4)", 500);
            }
        }

        // 5. FACTOR SELECTION
        if (data.factor_tag && data.factor_tag !== "None") {
            const chips = document.querySelectorAll('.chip');
            chips.forEach(chip => {
                if (chip.innerText.toUpperCase() === data.factor_tag.toUpperCase()) {
                    if (!chip.classList.contains('selected')) {
                        chip.click(); 
                    }
                }
            });
        }

        // 6. FINALIZE & SAVE
        if (data.action === 'finalize_log') {
            // SAM'S FIX: Trigger the "Rich" save function that has Prestige
            window.saveSleepLog(); 
            
            setTimeout(() => {
                // Clear the command so it doesn't run twice
                // alexaRef.set(null); 
            }, 3000);
        }

    });

    // ==========================================
    // 💾 AUTO-SAVE (DRAFT) SYSTEM
    // ==========================================
    function initAutoSave() {
        const savedBed = localStorage.getItem('draft_bedtime');
        const savedWake = localStorage.getItem('draft_waketime');
        const savedQuality = localStorage.getItem('draft_quality');
        const savedFeel = localStorage.getItem('draft_feeling');

        if(savedBed) document.getElementById('bedtime').value = savedBed;
        if(savedWake) document.getElementById('waketime').value = savedWake;
        if(savedQuality) {
            document.getElementById('quality').value = savedQuality;
            document.getElementById('qualityVal').innerText = savedQuality;
        }
        if(savedFeel) document.getElementById('sleepFeeling').value = savedFeel;
        
        if(savedBed && savedWake) calculateDuration();

        const ids = ['bedtime', 'waketime', 'quality', 'sleepFeeling'];
        ids.forEach(id => {
            const el = document.getElementById(id);
            if(el) {
                el.addEventListener(id === 'sleepFeeling' ? 'change' : 'input', (e) => {
                    localStorage.setItem('draft_' + id, e.target.value);
                });
            }
        });
    }

    function clearDraft() {
        ['bedtime', 'waketime', 'quality', 'sleepFeeling'].forEach(k => localStorage.removeItem('draft_'+k));
    }

})();