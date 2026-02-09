


// --- LIFEHUB CORE: FLO TRACKER ---

// 1. CONFIGURATION & STARTUP
const floConfig = { 
  apiKey: "AIzaSyABhqON4h0GHjFbZaDT1ysSprmpdczyC6I",
  authDomain: "lifehub-cae1d.firebaseapp.com",
  databaseURL: "https://lifehub-cae1d-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "lifehub-cae1d",
  storageBucket: "lifehub-cae1d.firebasestorage.app",
  messagingSenderId: "471522181748",
  appId: "1:471522181748:web:6861392a45fbbbec8dc721",
  measurementId: "G-2R3WDZNXKG"
};

// 2. SAFE INITIALIZATION (Prevents "App already exists" errors)
let floApp;
try {
    floApp = firebase.app("FloApp");
} catch (e) {
    floApp = firebase.initializeApp(floConfig, "FloApp");
}

// 3. DEFINITIONS
const dbCloud = floApp.database();
const analytics = floApp.analytics();

// --- APP LOGIC STARTS HERE ---
const APP_KEY = "lifehub_flo_v1";

let currentDate = new Date();

// --- STARTUP ENGINE ---
console.log("Flo Engine: Initializing (Compat Mode)..."); 

document.addEventListener('DOMContentLoaded', () => {
    // 1. CLOUD SYNC LISTENER (The Download)
    const dbRef = dbCloud.ref('flo_tracker');
    
    dbRef.on('value', (snapshot) => {
        const data = snapshot.val();
        if (data) {
            localStorage.setItem(APP_KEY, JSON.stringify(data));
            console.log("Flo Engine: Cloud Synced.");
            updateUI();
            checkMissedLog();
        } else {
            console.log("Flo Engine: Connected, but cloud is empty.");
        }
    });

    // 2. Activate Date Picker
    const input = document.getElementById('datePickerInput');
    if(input) {
        input.valueAsDate = new Date();
        input.addEventListener('change', (e) => {
            if(e.target.value) {
                const parts = e.target.value.split('-');
                currentDate = new Date(parts[0], parts[1] - 1, parts[2]);
                updateUI();
            }
        });
    }

    // 3. Initial Paint
    updateUI();
});

// --- CLOUD SYNC FUNCTION (The Upload) ---
function syncToCloud() {
    const localData = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    
    // Save to Firebase using Compat Syntax
    dbCloud.ref('flo_tracker').set(localData)
        .then(() => console.log("Data saved to Cloud."))
        .catch((err) => console.error("Cloud Error:", err));
}

// MAIN UI UPDATE FUNCTION
function updateUI() {
    // 1. PREPARE DATA (Moved to top)
    const options = { weekday: 'long', month: 'long', day: 'numeric' };
    const dateText = document.getElementById('dateDisplay');
    if(dateText) dateText.innerText = currentDate.toLocaleDateString('en-US', options).toUpperCase();
    
    const logDateText = document.getElementById('logDateDisplay');
    if(logDateText) {
        logDateText.innerHTML = `${currentDate.toLocaleDateString('en-US')} <span class="material-symbols-rounded icon-sm">calendar_today</span>`;
    }

    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    const dateKey = getLocalKey(currentDate);
    const dayData = db[dateKey] || {}; // Load today's data

    // --- NEW: THE STAMPER ---
    // If the master button is ON, we force-stamp this date as Menstrual in the DB.
    // This ensures history remembers Day 4, 5, 6 even after you turn the button off.
    if (db.isPeriodActive) {
        if (!dayData.isMenstrual) {
            dayData.isMenstrual = true;
            db[dateKey] = dayData;
            localStorage.setItem(APP_KEY, JSON.stringify(db));
        }
    }

    // 2. PHASE LOGIC
    let cycleDay = getCycleDay(currentDate);
    updatePhaseVisuals(cycleDay, dayData); // <--- We now pass dayData!

    // 3. BUTTON STATE
    const mainBtn = document.querySelector('.btn-main-log');
    if(mainBtn) {
        if (db.isPeriodActive) {
            mainBtn.innerHTML = `PERIOD HAS ENDED <span class="material-symbols-rounded drop">water_drop</span>`;
            mainBtn.classList.add('active-period');
            mainBtn.onclick = endPeriod; 
        } else {
            mainBtn.innerHTML = `LOG PERIOD START <span class="material-symbols-rounded drop">water_drop</span>`;
            mainBtn.classList.remove('active-period');
            mainBtn.onclick = openPeriodModal;
        }
    }

    // 4. REST OF UI
    updateButtons(dayData.pill);
    updateStreak();
    updateBubbles();
    updateAlexaState();
    updateTodayLogUI(dayData);
}

// --- HELPER: GET CYCLE DAY (SYNC POINT) ---
function getCycleDay(dateToCheck) {
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    let cycleDay = 1;

    if (db.lastPeriodDate) {
        const lastP = new Date(db.lastPeriodDate);
        const diffTime = dateToCheck - lastP;
        
        if (diffTime >= 0) {
            cycleDay = Math.floor(diffTime / (1000 * 60 * 60 * 24)) + 1;
        } 
        else {
            cycleDay = ((dateToCheck.getDate() - 1) % 28) + 1;
        }
    } else {
        cycleDay = ((dateToCheck.getDate() - 1) % 28) + 1;
    }
    return cycleDay;
}

// PHASE SWITCHER
function updatePhaseVisuals(day, dayData = {}) { // <--- Added dayData parameter
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    const body = document.body;
    const title = document.getElementById('phaseTitle');
    const subtitle = document.getElementById('cycleDaySubtitle');

    body.className = ''; 

    // RULE 1: MENSTRUAL 
    // A. Day 1-3 (Hardcoded Minimum)
    // B. OR The Global Button is ON (Right Now)
    // C. OR The Day has a 'isMenstrual' stamp (History)
    if (day <= 3 || db.isPeriodActive || dayData.isMenstrual) {
        body.classList.add('theme-menstrual');
        title.innerText = "MENSTRUAL";
    } 
    // RULE 2: FOLLICULAR
    else if (day >= 4 && day <= 12) {
        body.classList.add('theme-follicular');
        title.innerText = "FOLLICULAR";
    } 
    // RULE 3: OVULATION
    else if (day >= 13 && day <= 16) {
        body.classList.add('theme-ovulation');
        title.innerText = "OVULATION";
    } 
    // RULE 4: LUTEAL
    else {
        body.classList.add('theme-luteal');
        title.innerText = "LUTEAL";
    }

    subtitle.innerText = `Day ${day} of cycle`;
}

// BUTTON CLICK FUNCTION
window.setPill = function(status) {
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    const dateKey = getLocalKey(currentDate);
    const dayData = db[dateKey] || {};

    if (dayData.pill === status) {
        delete dayData.pill;
    } else {
        dayData.pill = status;
    }

    db[dateKey] = dayData;
    localStorage.setItem(APP_KEY, JSON.stringify(db));
    syncToCloud(); // <--- SYNC
    updateUI();
    handleAltheaPayout(status);
}

// VISUAL UPDATES
function updateButtons(status) {
    ['btnPillOntime', 'btnPillLate', 'btnPillStock', 'btnPillMissed'].forEach(id => {
        const btn = document.getElementById(id);
        if(btn) {
            btn.className = 'btn-pill'; 
            if(id.includes('Ontime')) btn.innerText = "ON TIME";
            if(id.includes('Late')) btn.innerText = "LATE";
            if(id.includes('Stock')) btn.innerText = "NO STOCK";
            if(id.includes('Missed')) btn.innerText = "MISSED";
        }
    });

    if(status) {
        const map = {
            'ontime': { id: 'btnPillOntime', class: 'active-success', label: 'ON TIME ✓' },
            'late':   { id: 'btnPillLate',   class: 'active-warn',    label: 'LATE ✓' },
            'nostock':{ id: 'btnPillStock',  class: 'active-danger',  label: 'NO STOCK' },
            'missed': { id: 'btnPillMissed', class: 'active-danger',  label: 'MISSED' }
        };
        const config = map[status];
        if(config) {
            const btn = document.getElementById(config.id);
            if(btn) {
                btn.classList.add(config.class);
                if(config.label) btn.innerText = config.label;
            }
        }
    }
}

function updateStreak() {
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    let streak = 0;
    let pointer = new Date();
    
    for(let i=0; i<365; i++) {
        const key = getLocalKey(pointer);
        const data = db[key] || {};
        
        if(i===0 && !data.pill) {
            pointer.setDate(pointer.getDate() - 1);
            continue;
        }
        
        if(data.pill === 'ontime' || data.pill === 'late') {
            streak++;
        } else {
            break;
        }
        pointer.setDate(pointer.getDate() - 1);
    }
    
    const el = document.getElementById('pillStreak');
    if(el) el.innerText = streak + " Days";
}

function updateBubbles() {
    const bubbles = document.querySelectorAll('.week-bubbles .bubble');
    const startOfWeek = new Date(currentDate);
    startOfWeek.setDate(currentDate.getDate() - currentDate.getDay());
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};

    bubbles.forEach((b, i) => {
        const d = new Date(startOfWeek);
        d.setDate(startOfWeek.getDate() + i);
        
        const key = getLocalKey(d);
        const data = db[key] || {};

        b.className = 'bubble'; 
        b.style = ""; 
        b.innerText = ["S","M","T","W","T","F","S"][i];

        if(data.pill === 'ontime' || data.pill === 'late') b.classList.add('status-pink');
        else if(data.pill === 'missed' || data.pill === 'nostock') b.classList.add('status-burgundy');
        else if(i===0 || i===6) b.classList.add('default-weekend');
        else b.classList.add('default-weekday');

        if(key === getLocalKey(currentDate)) {
            b.classList.add('selected-day-indicator');
        }
    });
}

// --- CALENDAR FIXES ---
window.openCalendar = function() {
    const input = document.getElementById('datePickerInput');
    if (input && 'showPicker' in HTMLInputElement.prototype) {
        try { input.showPicker(); } catch (error) { input.click(); }
    } else { input.click(); }
}

window.datePicked = function(input) {
    if(input.value) {
        const parts = input.value.split('-');
        currentDate = new Date(parts[0], parts[1] - 1, parts[2]);
        updateUI();
    }
}

// --- LOGIC: AUTO-MARK MISSED ---
function checkMissedLog() {
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    const key = getLocalKey(yesterday);
    const dayData = db[key] || {};

    if (!dayData.pill) {
        dayData.pill = 'missed';
        db[key] = dayData;
        localStorage.setItem(APP_KEY, JSON.stringify(db));
        syncToCloud(); // <--- SYNC
        console.log(`Flo Engine: Auto-marked ${key} as MISSED`);
    }
}

// --- CYCLE ENGINE ---
window.openPeriodModal = function() {
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    const modal = document.getElementById('periodModal');
    const title = document.getElementById('modalTitle');
    const msg = document.getElementById('modalMessage');
    
    modal.classList.remove('hidden');

    if (!db.lastPeriodDate) {
        title.innerText = "Welcome, Jen";
        msg.innerText = "Is today the first day of your period? This will start your cycle tracking.";
        return;
    }

    const lastDate = new Date(db.lastPeriodDate);
    const expectedDate = new Date(lastDate);
    expectedDate.setDate(lastDate.getDate() + 28); 
    
    const diffTime = currentDate - expectedDate; 
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (Math.abs(diffDays) <= 3) {
        title.innerText = "Perfect Timing!";
        msg.innerText = "Your cycle is right on track. Ready to log Day 1?";
    } else if (diffDays > 0) {
        title.innerText = "Cycle Update";
        msg.innerText = `You are ${diffDays} days later than expected. We will adjust the cycle count.`;
    } else {
        title.innerText = "Cycle Update";
        msg.innerText = `You are ${Math.abs(diffDays)} days early. We will reset to Day 1.`;
    }
}

window.confirmPeriodStart = function() {
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    db.lastPeriodDate = currentDate.toISOString(); 
    db.isPeriodActive = true;
    db.altheaStreak = 0; 
    localStorage.setItem(APP_KEY, JSON.stringify(db));
    syncToCloud(); 
    closeModal();
    updateUI(); 
}

window.endPeriod = function() {
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    db.isPeriodActive = false;
    localStorage.setItem(APP_KEY, JSON.stringify(db));
    syncToCloud(); // <--- SYNC
    updateUI(); 
}

window.closeModal = function() {
    document.getElementById('periodModal').classList.add('hidden');
}

// --- MOOD TRACKER ENGINE ---
let activeMoods = new Set(); // Use a Set to handle multiple unique moods

window.openMoodModal = function() {
    document.getElementById('moodModal').classList.remove('hidden');
    // Reset visual state based on previously saved data if you wanted, 
    // but for now let's start fresh for a new entry
    activeMoods.clear();
    document.querySelectorAll('.mood-item').forEach(el => el.classList.remove('selected'));
}

window.closeMoodModal = function() {
    document.getElementById('moodModal').classList.add('hidden');
}

window.selectMood = function(element, moodName) {
    // Toggle Logic: If it's there, remove it. If not, add it.
    if (activeMoods.has(moodName)) {
        activeMoods.delete(moodName);
        element.classList.remove('selected');
    } else {
        activeMoods.add(moodName);
        element.classList.add('selected');
    }
}

window.saveMoodEntry = function() {
    if(activeMoods.size === 0) {
        closeMoodModal();
        return;
    }
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    const dateKey = getLocalKey(currentDate);
    const dayData = db[dateKey] || {};
    
    // 1. SAVE THE DATA
    const moodList = Array.from(activeMoods);
    dayData.mood = moodList;
    
    // 2. SMART PAYOUT (Bundled)
    if (!dayData.rewards) dayData.rewards = {}; // Ensure container exists
    
    if (!dayData.rewards['MOOD']) {
        // Pay the bounty
        const desc = `Mood Log: ${moodList.join(', ')}`; // Detailed Receipt
        payPrestige(250, desc);
        
        // Mark as Paid
        dayData.rewards['MOOD'] = true;

        // Handle Streak
        db.moodStreak = (db.moodStreak || 0) + 1;
        if(db.moodStreak > 30) db.moodStreak = 1; 
        checkGenericStreak('MOOD', db.moodStreak);
    }

    // 3. SINGLE SAVE & SYNC
    db[dateKey] = dayData;
    localStorage.setItem(APP_KEY, JSON.stringify(db));
    syncToCloud(); 
    
    updateTodayLogUI(dayData); 
    closeMoodModal();
}

function updateTodayLogUI(dayData) {
    const rows = document.querySelectorAll('.log-row');
    rows.forEach(row => {
        const key = row.querySelector('.key').innerText;
        const val = row.querySelector('.val');
        
        if(key.includes('MOOD')) {
    // Check if it's a list (array) or a single word (legacy data)
    if (Array.isArray(dayData.mood)) {
        val.innerText = dayData.mood.join(', '); // Join with comma: "HAPPY, TIRED"
    } else {
        val.innerText = dayData.mood || "CALM";
    }
    if(dayData.mood) val.classList.add('accent');
}
        if(key.includes('FLOW')) {
            val.innerText = dayData.flow || "NORMAL"; 
            if(dayData.flow) val.classList.add('accent');
        }
        if(key.includes('ACTIVITY')) {
            val.innerText = dayData.activity || "PREFER NOT TO SAY"; 
            if(dayData.activity) val.classList.add('accent');
            else val.classList.remove('accent');
        }
        if(key.includes('SYMPTOMS')) {
            if (dayData.symptoms && dayData.symptoms.length > 0) {
                val.innerText = dayData.symptoms.join(', ');
                val.classList.add('accent');
            } else {
                val.innerText = "NONE";
                val.classList.remove('accent');
            }
        }
        if(key.includes('MEDICINE')) {
            if (dayData.medicine && dayData.medicine.length > 0) {
                val.innerText = dayData.medicine.join(', ');
                val.classList.add('accent');
            } else {
                val.innerText = "NONE";
                val.classList.remove('accent');
            }
        }
        if(key.includes('BASAL TEMP')) {
            if (dayData.temp) {
                val.innerText = dayData.temp;
                val.classList.add('accent');
            } else {
                val.innerText = "NONE";
                val.classList.remove('accent');
            }
        }
        if(key.includes('DISCHARGE')) {
            if (dayData.discharge) {
                val.innerText = dayData.discharge;
                val.classList.add('accent');
            } else {
                val.innerText = "NORMAL"; 
                val.classList.remove('accent');
            }
        }
        if(key.includes('NOTES')) {
            if (dayData.notes && dayData.notes.trim().length > 0) {
                val.innerText = "YES";
                val.classList.add('accent');
            } else {
                val.innerText = "NO";
                val.classList.remove('accent');
            }
        }
    });
}

// --- FLOW TRACKER ENGINE ---
let tempSelectedFlow = "";
window.openFlowModal = function() {
    document.getElementById('flowModal').classList.remove('hidden');
    tempSelectedFlow = ""; 
    document.querySelectorAll('.flow-item').forEach(el => el.classList.remove('selected'));
}
window.closeFlowModal = function() { document.getElementById('flowModal').classList.add('hidden'); }
window.selectFlow = function(element, flowName) {
    document.querySelectorAll('.flow-item').forEach(el => el.classList.remove('selected'));
    element.classList.add('selected');
    tempSelectedFlow = flowName;
}
window.saveFlowEntry = function() {
    if(!tempSelectedFlow) { closeFlowModal(); return; }
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    const dateKey = getLocalKey(currentDate);
    const dayData = db[dateKey] || {};
    dayData.flow = tempSelectedFlow;
    db[dateKey] = dayData;
    localStorage.setItem(APP_KEY, JSON.stringify(db));
    syncToCloud(); // <--- SYNC
    updateTodayLogUI(dayData);
    payPrestige(300, "Daily Log: Flow info");
    closeFlowModal();
}

// --- ACTIVITY TRACKER ENGINE ---
let tempSelectedActivity = "";
window.openActivityModal = function() {
    document.getElementById('activityModal').classList.remove('hidden');
    tempSelectedActivity = ""; 
    document.querySelectorAll('.activity-item').forEach(el => el.classList.remove('selected'));
}
window.closeActivityModal = function() { document.getElementById('activityModal').classList.add('hidden'); }
window.selectActivity = function(element, actName) {
    document.querySelectorAll('.activity-item').forEach(el => el.classList.remove('selected'));
    element.classList.add('selected');
    tempSelectedActivity = actName;
}

window.saveActivityEntry = function() {
    if(!tempSelectedActivity) { closeActivityModal(); return; }
    
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    const dateKey = getLocalKey(currentDate);
    const dayData = db[dateKey] || {};
    
    // 1. SAVE DATA
    dayData.activity = tempSelectedActivity;
    
    // 2. SMART PAYOUT
    if (!dayData.rewards) dayData.rewards = {};
    
    if (!dayData.rewards['ACTIVITY']) {
        // Detailed Receipt
        const desc = `Activity Log: ${tempSelectedActivity}`; 
        payPrestige(200, desc);
        
        dayData.rewards['ACTIVITY'] = true;
        
        // Handle Streak
        db.activityStreak = (db.activityStreak || 0) + 1;
        if(db.activityStreak > 30) db.activityStreak = 1; 
        checkGenericStreak('ACTIVITY', db.activityStreak);
    }
    
    // 3. SINGLE SAVE & SYNC
    db[dateKey] = dayData;
    localStorage.setItem(APP_KEY, JSON.stringify(db));
    syncToCloud(); 
    
    updateTodayLogUI(dayData);
    closeActivityModal();
}

// --- SYMPTOMS ENGINE (MULTI-SELECT) ---
let activeSymptoms = new Set(); 
window.openSymptomsModal = function() { document.getElementById('symptomsModal').classList.remove('hidden'); }
window.closeSymptomsModal = function() { document.getElementById('symptomsModal').classList.add('hidden'); }

window.toggleSymptom = function(el, name) {
    const master = document.querySelector('.symptom-master-toggle');
    const allItems = document.querySelectorAll('.s-item');

    if (name === 'EVERYTHING IS FINE') {
        activeSymptoms.clear();
        allItems.forEach(item => item.classList.remove('selected'));
        if (activeSymptoms.has('EVERYTHING IS FINE')) {
            activeSymptoms.delete('EVERYTHING IS FINE');
            master.classList.remove('selected');
        } else {
            activeSymptoms.add('EVERYTHING IS FINE');
            master.classList.add('selected');
        }
        return;
    }

    activeSymptoms.delete('EVERYTHING IS FINE');
    master.classList.remove('selected');

    if (activeSymptoms.has(name)) {
        activeSymptoms.delete(name);
        el.classList.remove('selected');
    } else {
        activeSymptoms.add(name);
        el.classList.add('selected');
    }
}

window.saveSymptomsEntry = function() {
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    const dateKey = getLocalKey(currentDate);
    const dayData = db[dateKey] || {};
    let finalList = Array.from(activeSymptoms);
    const customText = document.getElementById('symptomSpecify').value;
    if (customText.trim() !== "") { finalList.push(customText); }
    dayData.symptoms = finalList;
    db[dateKey] = dayData;
    localStorage.setItem(APP_KEY, JSON.stringify(db));
    syncToCloud(); // <--- SYNC
    updateTodayLogUI(dayData);
    payPrestige(300, "Daily Log: Symptoms info");
    closeSymptomsModal();
}

// --- MEDICINE ENGINE (MULTI-SELECT) ---
let activeMeds = new Set();
window.openMedicineModal = function() { document.getElementById('medicineModal').classList.remove('hidden'); }
window.closeMedicineModal = function() { document.getElementById('medicineModal').classList.add('hidden'); }
window.toggleMedicine = function(el, name) {
    if (activeMeds.has(name)) {
        activeMeds.delete(name);
        el.classList.remove('selected');
    } else {
        activeMeds.add(name);
        el.classList.add('selected');
    }
}
window.saveMedicineEntry = function() {
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    const dateKey = getLocalKey(currentDate);
    const dayData = db[dateKey] || {};
    let finalList = Array.from(activeMeds);
    const customText = document.getElementById('medSpecify').value;
    if (customText.trim() !== "") { finalList.push(customText); }
    dayData.medicine = finalList;
    db[dateKey] = dayData;
    localStorage.setItem(APP_KEY, JSON.stringify(db));
    syncToCloud(); // <--- SYNC
    updateTodayLogUI(dayData);
    payPrestige(300, "Daily Log: Medicine");
    closeMedicineModal();
}

// --- BASAL TEMP ENGINE ---
window.openTempModal = function() {
    document.getElementById('tempModal').classList.remove('hidden');
    setTimeout(() => document.getElementById('tempInput').focus(), 100);
}
window.closeTempModal = function() { document.getElementById('tempModal').classList.add('hidden'); }

window.saveTempEntry = function() {
    const input = document.getElementById('tempInput');
    const value = input.value;
    if(!value) { closeTempModal(); return; }
    
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    const dateKey = getLocalKey(currentDate);
    const dayData = db[dateKey] || {};
    
    // 1. SAVE DATA
    dayData.temp = value + "°C";
    
    // 2. SMART PAYOUT
    if (!dayData.rewards) dayData.rewards = {};
    
    if (!dayData.rewards['TEMP']) {
        // Detailed Receipt
        const desc = `Basal Temp: ${value}°C`; 
        payPrestige(200, desc);
        
        dayData.rewards['TEMP'] = true;
        
        // Handle Streak (Using TEMP category)
        db.tempStreak = (db.tempStreak || 0) + 1;
        checkGenericStreak('TEMP', db.tempStreak);
    }
    
    // 3. SINGLE SAVE & SYNC
    db[dateKey] = dayData;
    localStorage.setItem(APP_KEY, JSON.stringify(db));
    syncToCloud(); 
    
    updateTodayLogUI(dayData);
    closeTempModal();
    input.value = "";
}

// --- DISCHARGE ENGINE ---
let tempSelectedDischarge = "";
window.openDischargeModal = function() {
    document.getElementById('dischargeModal').classList.remove('hidden');
    tempSelectedDischarge = ""; 
    document.querySelectorAll('.d-item').forEach(el => el.classList.remove('selected'));
}
window.closeDischargeModal = function() { document.getElementById('dischargeModal').classList.add('hidden'); }
window.selectDischarge = function(element, val) {
    document.querySelectorAll('.d-item').forEach(el => el.classList.remove('selected'));
    element.classList.add('selected');
    tempSelectedDischarge = val;
}


window.saveDischargeEntry = function() {
    if(!tempSelectedDischarge) { closeDischargeModal(); return; }
    
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    const dateKey = getLocalKey(currentDate);
    const dayData = db[dateKey] || {};
    
    // 1. SAVE DATA
    dayData.discharge = tempSelectedDischarge;
    
    // 2. SMART PAYOUT
    if (!dayData.rewards) dayData.rewards = {};
    
    if (!dayData.rewards['DISCHARGE']) {
        // Detailed Receipt
        const desc = `Discharge Log: ${tempSelectedDischarge}`; 
        payPrestige(200, desc);
        
        dayData.rewards['DISCHARGE'] = true;
        
        // Handle Streak
        db.dischargeStreak = (db.dischargeStreak || 0) + 1;
        checkGenericStreak('DISCHARGE', db.dischargeStreak);
    }
    
    // 3. SINGLE SAVE & SYNC
    db[dateKey] = dayData;
    localStorage.setItem(APP_KEY, JSON.stringify(db));
    syncToCloud(); 
    
    updateTodayLogUI(dayData);
    closeDischargeModal();
}
// --- NOTES ENGINE ---
window.openNotesModal = function() {
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    const dateKey = getLocalKey(currentDate);
    const dayData = db[dateKey] || {};
    document.getElementById('dailyNoteInput').value = dayData.notes || "";
    document.getElementById('notesModal').classList.remove('hidden');
    setTimeout(() => document.getElementById('dailyNoteInput').focus(), 100);
}
window.closeNotesModal = function() { document.getElementById('notesModal').classList.add('hidden'); }
window.saveNotesEntry = function() {
    const text = document.getElementById('dailyNoteInput').value;
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    const dateKey = getLocalKey(currentDate);
    const dayData = db[dateKey] || {};
    dayData.notes = text;
    db[dateKey] = dayData;
    localStorage.setItem(APP_KEY, JSON.stringify(db));
    syncToCloud(); // <--- SYNC
    updateTodayLogUI(dayData);
if (!isPaidToday('NOTES')) {
        payPrestige(500, "Daily Log: Notes");
    }
    closeNotesModal();
}

// --- LOG PANEL DATE PICKER ---
window.openLogCalendar = function() {
    const input = document.getElementById('logDatePickerInput');
    if (input && 'showPicker' in HTMLInputElement.prototype) {
        try { input.showPicker(); } catch (error) { input.click(); }
    } else { input.click(); }
}
window.logDatePicked = function(input) {
    if(input.value) {
        const parts = input.value.split('-');
        currentDate = new Date(parts[0], parts[1] - 1, parts[2]);
        updateUI(); 
    }
}

// --- CALENDAR VIEW ENGINE ---
let calViewDate = new Date(); 
window.openCalendarView = function() {
    document.getElementById('calendarView').classList.remove('hidden');
    renderCalendar(); 
}
window.closeCalendarView = function() { document.getElementById('calendarView').classList.add('hidden'); }
window.changeMonth = function(offset) {
    calViewDate.setMonth(calViewDate.getMonth() + offset);
    renderCalendar();
}

// --- EXCLUSIVE TOGGLE LOGIC ---
window.switchFocusMode = function(activeId) {
    const modes = ['toggleActivity', 'toggleSymptoms', 'toggleMed', 'toggleTemp', 'toggleDischarge', 'toggleNotes'];
    if (document.getElementById(activeId).checked) {
        modes.forEach(id => {
            if (id !== activeId) {
                const el = document.getElementById(id);
                if(el) el.checked = false;
            }
        });
    }
    renderCalendar();
}

function renderCalendar() {
    const grid = document.getElementById('calendarGrid');
    const title = document.getElementById('calMonthTitle');
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    
    const showPhase     = document.getElementById('togglePhase')?.checked;
    const showPills     = document.getElementById('togglePills')?.checked;
    const showFlow      = document.getElementById('toggleFlow')?.checked;
    const showMood      = document.getElementById('toggleMood')?.checked;
    const showActivity  = document.getElementById('toggleActivity')?.checked;
    const showSymptoms  = document.getElementById('toggleSymptoms')?.checked;
    const showMed       = document.getElementById('toggleMed')?.checked;
    const showTemp      = document.getElementById('toggleTemp')?.checked;
    const showDischarge = document.getElementById('toggleDischarge')?.checked;
    const showNotes     = document.getElementById('toggleNotes')?.checked;

    if(!grid) return;
    grid.innerHTML = "";
    
    const options = { month: 'long', year: 'numeric' };
    title.innerText = calViewDate.toLocaleDateString('en-US', options);

    const year = calViewDate.getFullYear();
    const month = calViewDate.getMonth();
    const firstDayIndex = new Date(year, month, 1).getDay(); 
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    
    for(let i=0; i<firstDayIndex; i++) { grid.appendChild(document.createElement('div')); }
    
    for(let d=1; d<=daysInMonth; d++) {
        const cell = document.createElement('div');
        cell.className = 'clean-tile'; 
        
        cell.onclick = function() {
            currentDate = new Date(year, month, d); 
            updateUI();           
            closeCalendarView();  
        };

        const dateObj = new Date(year, month, d); 
        const dateKey = getLocalKey(dateObj); 
        const dayData = db[dateKey] || {};

        // --- LAYER 1: PILL ---
        let pillHtml = '';
        if (showPills && dayData.pill) {
            let pClass = 'pb-success'; 
            if (dayData.pill === 'missed' || dayData.pill === 'nostock') pClass = 'pb-danger';
            pillHtml = `<span class="material-symbols-rounded pill-badge ${pClass}">pill</span>`;
        }

        // --- LAYER 2: MOOD ---
        let moodHtml = '';
        if (showMood && dayData.mood) {
            const moodMap = {
                'ELATED': 'sentiment_excited', 'EXCITED': 'sentiment_very_satisfied', 'HAPPY': 'mood',
                'OKAY': 'sentiment_satisfied', 'CALM': 'sentiment_calm', 'MEH': 'sentiment_neutral',
                'HOLDING ON': 'sentiment_content', 'NOT OKAY': 'sentiment_dissatisfied', 'CONFUSED': 'mood_bad',
                'SAD': 'sentiment_sad', 'DEPRESSED': 'sentiment_frustrated', 'STRESSED': 'sentiment_stressed',
                'ANXIOUS': 'sentiment_very_dissatisfied', 'SICK': 'sick', 'IRATE': 'sentiment_extremely_dissatisfied',
                'PLAYFUL': 'face_6', 'HUMPY': 'cruelty_free', 'NEUTRAL': 'filter_drama'
            };

            // 1. Standardize data to an Array (handles old single entries + new multi entries)
            const moodList = Array.isArray(dayData.mood) ? dayData.mood : [dayData.mood];
            
            // 2. Slice to grab only the top 2
            const topTwo = moodList.slice(0, 2);

            // 3. Build the HTML
            let icons = '';
            topTwo.forEach(m => {
                const icon = moodMap[m] || 'sentiment_neutral';
                icons += `<span class="material-symbols-rounded">${icon}</span>`;
            });

            // 4. Wrap in our new container
            if (topTwo.length > 0) {
                moodHtml = `<div class="mood-group-center">${icons}</div>`;
            }
        }

        // --- LAYER 3: TEMP ---
        let tempHtml = '';
        if (showTemp && dayData.temp) {
            tempHtml = `<div class="mini-text-tc">${dayData.temp}</div>`;
        }

        // --- LAYER 4: FLOW ---
        let dropsHtml = '';
        if (showFlow && dayData.flow) {
            let count = 1;
            if(dayData.flow === 'LIGHT') count = 2;
            if(dayData.flow === 'NORMAL') count = 3;
            if(dayData.flow === 'HEAVY') count = 4;
            if(dayData.flow === 'VERY HEAVY') count = 5;
            dropsHtml = `<div class="flow-indicators">`;
            for(let k=0; k<count; k++) dropsHtml += `<span class="material-symbols-rounded mini-drop">water_drop</span>`;
            dropsHtml += `</div>`;
        }

        // --- LAYER 5: BOTTOM LEFT (Symptoms/Med) ---
        let blHtml = '';
        if ((showSymptoms && dayData.symptoms && dayData.symptoms.length > 0) || 
            (showMed && dayData.medicine && dayData.medicine.length > 0)) {
            blHtml = `<div class="bl-group">`;
            if(showSymptoms && dayData.symptoms) {
                const symMap = {
                    'EVERYTHING IS FINE': 'thumb_up', 'ACNE': 'scatter_plot', 'HAIRFALL': 'emergency_heat_2',
                    'NAUSEA': 'sick', 'CHILLS': 'sick', 'FEVERISH': 'sick', 'COLD': 'sick',
                    'DIZZINESS': 'sentiment_stressed', 'FATIGUE': 'sentiment_stressed', 
                    'HEADACHE': 'sentiment_stressed', 'MIGRAINE': 'sentiment_stressed', 
                    'DIARRHEA': 'sentiment_stressed', 'CONSTIPATION': 'sentiment_stressed',
                    'BACKACHE': 'sentiment_stressed', 'BODY ACHE': 'sentiment_stressed', 
                    'STOMACHACHE': 'sentiment_stressed', 'WEARING DIAPER': 'bath_bedrock', 'TENDER BREAST': 'adjust',
                    'BLOATING': 'bubble_chart', 'CRAMPS': 'gynecology', 'ITCHINESS': 'microbiology', 
                    'DRYNESS': 'microbiology', 'IRRITATION': 'microbiology'
                };
                let uniqueIcons = new Set();
                dayData.symptoms.forEach(s => {
                    const cleanS = s.trim().toUpperCase();
                    if(symMap[cleanS]) uniqueIcons.add(symMap[cleanS]);
                    else uniqueIcons.add('healing'); 
                });
                uniqueIcons.forEach(icon => {
                    blHtml += `<span class="material-symbols-rounded mini-icon-bl">${icon}</span>`;
                });
            }
            if(showMed && dayData.medicine && dayData.medicine.length > 0) {
                for(let i = 0; i < dayData.medicine.length; i++) {
                    blHtml += `<span class="material-symbols-rounded mini-icon-bl">pill</span>`;
                }
            }
            blHtml += `</div>`;
        }

        // --- LAYER 6: ACTIVITY ---
        let activityHtml = '';
        if (showActivity && dayData.activity) {
            const actMap = {
                'LOW DRIVE': 'battery_low', 'NEUTRAL DRIVE': 'fireplace',
                'HIGH DRIVE': 'local_fire_department', 'PROTECTED SEX': 'shield_with_heart',
                'UNPROTECTED SEX': 'partner_heart', 'SELF-LOVING': 'volunteer_activism',
                'PREFER NOT TO SAY': 'heart_smile'
            };
            let icon = actMap[dayData.activity] || 'favorite';
            activityHtml = `<span class="material-symbols-rounded mini-icon-activity">${icon}</span>`;
        }

        // --- LAYER 7: DISCHARGE ---
        let disHtml = '';
        if(showDischarge && dayData.discharge) {
            const shortMap = {
                'NORMAL DISCHARGE': 'NORMAL', 'STICKY': 'STICKY', 'CREAMY': 'CREAMY', 'WATERY': 'WATERY',
                'EGG WHITE': 'EGG WHITE', 'WITH BLOOD': 'BLOODY', 'GREEN': 'GREEN',
                'NORMAL BLEEDING': 'BLEEDING', 'HEAVY BLOOD CLOT': 'HEAVY CLOTS'
            };
            const displayText = shortMap[dayData.discharge] || dayData.discharge;
            disHtml = `<div class="mini-text-discharge">${displayText}</div>`;
        }

        // --- LAYER 8: NOTES ---
        let notesHtml = '';
        if(showNotes && dayData.notes && dayData.notes.trim().length > 0) {
            notesHtml = `<span class="material-symbols-rounded mini-icon-note">description</span>`;
        }

        cell.innerHTML = `
            <span class="day-number-tl">${d}</span>
            ${pillHtml}
            ${moodHtml}
            ${tempHtml}
            ${dropsHtml}
            ${blHtml} 
            ${activityHtml} 
            ${disHtml}
            ${notesHtml}
        `;
        
        const todayKey = getLocalKey(new Date()); 
        if(dateKey === todayKey) cell.classList.add('is-today');
        
        if(showPhase && db.lastPeriodDate) {
            const lastP = new Date(db.lastPeriodDate);
            
            // 1. Normalize Dates (Set to Noon to avoid timezone/DST math errors)
            const d1 = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate(), 12, 0, 0);
            const d2 = new Date(lastP.getFullYear(), lastP.getMonth(), lastP.getDate(), 12, 0, 0);
            
            const diffTime = d1 - d2;
            const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
            
            if (diffDays >= 0) {
                // Cycle Day 1 is index 0 + 1. We loop every 28 days.
                const cycleDay = (diffDays % 28) + 1;
                
                // 2. APPLY COLORS (Mirrored Logic)
                // STEP A: Base Prediction (Mirroring the 3-Day Rule)
                if (cycleDay <= 3 || dayData.isMenstrual) {
                     cell.classList.add('phase-menstrual');
                }
                else if (cycleDay <= 12) {
                     cell.classList.add('phase-follicular');
                }
                else if (cycleDay <= 16) {
                     cell.classList.add('phase-ovulation');
                }
                else {
                     cell.classList.add('phase-luteal');
                }

                // STEP B: Real-Time Override (For Today Only)
                if (dateKey === todayKey && db.isPeriodActive) {
                     cell.classList.remove('phase-follicular', 'phase-ovulation', 'phase-luteal');
                     cell.classList.add('phase-menstrual');
                }
            } // <--- Closes (diffDays >= 0)
        } // <--- Closes (showPhase...)
        
        grid.appendChild(cell);
    } // <--- Closes the FOR loop
}

// --- TIMEZONE FIX HELPER ---
function getLocalKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// --- STATS ENGINE ---
window.openStatsModal = function() {
    calculateStats();
    document.getElementById('statsModal').classList.remove('hidden');
}

window.closeStatsModal = function() {
    document.getElementById('statsModal').classList.add('hidden');
}

// --- STATS ENGINE (BIOLOGICAL CYCLE) ---
function calculateStats() {
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    let moodStats = { happy: 0, neutral: 0, friction: 0, total: 0 };
    let libidoStats = { high: 0, med: 0, low: 0, total: 0 };
    let flowStats = { high: 0, med: 0, low: 0, total: 0 };

    let daysToLookBack = 7; 
    
    if (db.lastPeriodDate) {
        daysToLookBack = getCycleDay(new Date()); 
        daysToLookBack = Math.max(1, Math.min(daysToLookBack, 40)); 
    }

    for (let i = 0; i < daysToLookBack; i++) {
        let d = new Date();
        d.setDate(d.getDate() - i);
        const key = getLocalKey(d);
        const data = db[key] || {};

        if (data.mood) {
            // Convert to array if it isn't one
            const moods = Array.isArray(data.mood) ? data.mood : [data.mood];
            
            const moodGroups = {
                'HAPPY':    ['ELATED', 'EXCITED', 'HAPPY', 'OKAY', 'CALM', 'PLAYFUL', 'HUMPY'],
                'NEUTRAL':  ['MEH', 'HOLDING ON', 'NEUTRAL'],
                'FRICTION': ['IRATE', 'SICK', 'ANXIOUS', 'STRESSED', 'DEPRESSED', 'SAD', 'CONFUSED', 'NOT OKAY']
            };

            // Loop through ALL selected moods for that day
            moods.forEach(mStr => {
                const m = mStr.toUpperCase();
                if (moodGroups.HAPPY.includes(m))        moodStats.happy++;
                else if (moodGroups.NEUTRAL.includes(m)) moodStats.neutral++;
                else                                     moodStats.friction++;
                moodStats.total++;
            });
        }

        if (data.activity) {
            const a = data.activity;
            const libidoGroups = {
                'HIGH': ['HIGH DRIVE', 'SELF-LOVING', 'PROTECTED SEX', 'UNPROTECTED SEX'],
                'MED':  ['NEUTRAL DRIVE', 'PREFER NOT TO SAY'],
                'LOW':  ['LOW DRIVE']
            };
            if (libidoGroups.HIGH.includes(a))      libidoStats.high++;
            else if (libidoGroups.MED.includes(a))  libidoStats.med++;
            else                                    libidoStats.low++;
            libidoStats.total++;
        }

        if (data.flow) {
            const f = data.flow;
            const flowGroups = {
                'HIGH': ['HEAVY', 'VERY HEAVY'],
                'MED':  ['NORMAL'],
                'LOW':  ['SPOTTING', 'LIGHT']
            };
            if (flowGroups.HIGH.includes(f))     flowStats.high++;
            else if (flowGroups.MED.includes(f)) flowStats.med++;
            else                                 flowStats.low++;
            flowStats.total++;
        }
    }

    drawMoodDonut(moodStats);
    drawStandardDonut('donutLibido', libidoStats);
    drawStandardDonut('donutFlow', flowStats);
}

function drawMoodDonut(data) {
    const el = document.getElementById('donutMood');
    if (!el) return;
    if (data.total === 0) { el.style = "--p1:0%; --p2:0%;"; return; }
    const p1 = (data.happy / data.total) * 100;
    const p2 = p1 + ((data.neutral / data.total) * 100);
    el.style = `--p1: ${p1}%; --p2: ${p2}%;`;
}

function drawStandardDonut(id, data) {
    const el = document.getElementById(id);
    if (!el || data.total === 0) { if(el) el.style = "--p1:0%; --p2:0%;"; return; }
    const p1 = (data.high / data.total) * 100;
    const p2 = p1 + ((data.med / data.total) * 100);
    el.style = `--p1: ${p1}%; --p2: ${p2}%;`;
}

// --- RESET ENGINE ---
window.goToToday = function() {
    currentDate = new Date();
    const input = document.getElementById('datePickerInput');
    if(input) input.valueAsDate = new Date();
    updateUI();
    console.log("Warped back to Today.");
}


// ==========================================
// 💎 PRESTIGE BOUNTY HUNTER (The Integration)
// ==========================================

// 1. THE PAYOUT TRIGGER
function payPrestige(amount, description) {
    // Safety Check: Does the Bank exist?
    if (typeof window.deposit === 'function') {
        // We use "FLO TRACKER" as the Source
        window.deposit(amount, description, "FLO TRACKER");
    } else {
        console.warn("Prestige System not loaded. Points not awarded.");
    }
}

// 2. STREAK CALCULATOR (Generic)
function checkGenericStreak(category, days) {
    // Definition of rewards
    const rewards = {
        7: { amount: 0, label: '' }, // Placeholder, logic handled below based on category
        15: { amount: 0, label: '' },
        30: { amount: 0, label: '' }
    };

    // Category Specifics
    if (category === 'MOOD') {
        rewards[7] = { amount: 525, label: 'Mood Streak: 7 Days' };
        rewards[15] = { amount: 1500, label: 'Mood Streak: 15 Days' };
        rewards[30] = { amount: 3750, label: 'Mood Streak: 30 Days' };
    } 
    else if (['ACTIVITY', 'TEMP', 'DISCHARGE'].includes(category)) {
        rewards[7] = { amount: 420, label: `${category} Streak: 7 Days` };
        rewards[15] = { amount: 1200, label: `${category} Streak: 15 Days` };
        rewards[30] = { amount: 3000, label: `${category} Streak: 30 Days` };
    }

    // Check if we hit a milestone
    if (rewards[days]) {
        payPrestige(rewards[days].amount, rewards[days].label + " 🔥");
    }
}

// 3. DAILY CAP CHECKER
// Ensures you don't get paid twice for the same log on the same day
function isPaidToday(category) {
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    const dateKey = getLocalKey(currentDate);
    const dayData = db[dateKey] || {};
    
    // Create a 'rewards' object in the day data if it doesn't exist
    if (!dayData.rewards) dayData.rewards = {};
    
    if (dayData.rewards[category]) {
        return true; // Already paid
    } else {
        // Mark as paid
        dayData.rewards[category] = true;
        
        // Save to Local Storage
        db[dateKey] = dayData;
        localStorage.setItem(APP_KEY, JSON.stringify(db));
        
        // CRITICAL FIX: Send the "Paid" stamp to the cloud immediately
        // so the cloud doesn't overwrite us with an unpaid version.
        syncToCloud(); 
        
        return false; // Not paid yet, go ahead
    }
}

// 4. ALTHEA MANAGER
function handleAltheaPayout(status) {
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    const dateKey = getLocalKey(currentDate);
    const dayData = db[dateKey] || {};

    // A. PERIOD BUFFER CHECK
    if (db.isPeriodActive) {
        console.log("In Period Buffer. No Althea penalties or standard points.");
        return;
    }

    // --- 1. DEFINE VALUES ---
    const valueMap = {
        'ontime': 500,
        'late': 200,
        'nostock': 0,
        'missed': -2500
    };

    // --- 2. CALCULATE THE DIFFERENCE ---
    // What is the new value?
    const newValue = valueMap[status] || 0;
    
    // What did we ALREADY pay today? (Default to 0 if no record)
    const oldValue = dayData.altheaPaidAmount || 0; 
    
    // The Audit: Only pay/deduct the difference
    const difference = newValue - oldValue;

    // --- 3. EXECUTE TRANSACTION ---
    if (difference !== 0) {
        // Create a smart description
        let desc = `Althea: ${status.toUpperCase()}`;
        if (oldValue !== 0) {
            desc = `Althea Adjustment: ${status.toUpperCase()}`;
        }

        payPrestige(difference, desc);
        
        // Save the new "Paid Amount" so we don't double pay next time
        dayData.altheaPaidAmount = newValue;
    }

    // --- 4. STREAK LOGIC (Optimized) ---
    // Only calculate streak if it hasn't been locked in for today yet
    // This prevents "streak farming" by clicking buttons repeatedly
    if (!dayData.streakLocked) {
        if (status === 'ontime') {
            let streak = (db.altheaStreak || 0) + 1;
            db.altheaStreak = streak;
            
            // Check Milestones
            if (streak === 7) payPrestige(1050, "Althea Streak: 7 Days 🛡️");
            if (streak === 14) payPrestige(2800, "Althea Streak: 14 Days 🛡️");
            if (streak === 21) payPrestige(5250, "Althea Streak: 21 Days 🛡️");
            
            // Lock it so we don't count it again today
            dayData.streakLocked = true;
            
        } else if (status === 'late') {
            // Late counts for streak but maybe we don't award milestone bonuses?
            // Keeping it simple: it extends the count.
            db.altheaStreak = (db.altheaStreak || 0) + 1;
            dayData.streakLocked = true;

        } else if (status === 'missed') {
            db.altheaStreak = 0; // RESET STREAK
            dayData.streakLocked = true; 
        }
    }
    // If they switch from Missed -> On Time, we manually fix the reset error
    else if (status === 'ontime' && db.altheaStreak === 0 && dayData.streakLocked) {
        // This is a "Rescue" - they accidentally clicked missed, but fixed it.
        // We assume they had a streak yesterday. This is a rough estimation.
        // For V1, let's just set it to 1 to be safe, or we can leave it 0.
        // Let's grant 1.
        db.altheaStreak = 1;
    }

    // Save Everything
    db[dateKey] = dayData; // Make sure daily data is updated
    localStorage.setItem(APP_KEY, JSON.stringify(db));
}

// ==========================================
// 🚀 ALEXA REAL-TIME LISTENER (WEALTH EDITION)
// ==========================================
const alexaRef = firebase.database().ref('alexa_updates');

alexaRef.on('value', (snapshot) => {
    const data = snapshot.val();
    if (!data) return;

    console.log("⚡ Alexa FLO Command:", data);

    // Reload DB fresh to ensure we don't overwrite anything
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    let dataChanged = false;

    // --- HELPER: GET TODAY'S KEY ---
    const getTodayKey = () => {
        const d = new Date();
        const offset = d.getTimezoneOffset() * 60000;
        const local = new Date(d.getTime() - offset);
        return local.toISOString().split('T')[0];
    };
    const todayKey = getTodayKey();

    // Ensure today's object exists
    if (!db[todayKey]) db[todayKey] = {};
    const dayData = db[todayKey]; // Shortcut reference

    // ------------------------------------
    // 1. CYCLE TRIGGERS
    // ------------------------------------
    if (data.action === 'flo_start_period') {
        const now = new Date();
        db.lastPeriodDate = now.toISOString(); 
        db.isPeriodActive = true;
        db.altheaStreak = 0; 
        console.log("🔴 Period Started");
        dataChanged = true;
    }

    if (data.action === 'flo_end_period') {
        db.isPeriodActive = false;
        console.log("⚪ Period Ended");
        dataChanged = true;
    }

    // ------------------------------------
    // 2. PILL LOGGING (With Payout)
    // ------------------------------------
    if (data.action === 'flo_log_pill') {
        db[todayKey].pill = data.status; 
        
        // SAVE FIRST so the helper function sees the new status
        localStorage.setItem(APP_KEY, JSON.stringify(db));
        
        // TRIGGER PAYOUT (This helper handles the math, streaks, and saving)
        handleAltheaPayout(data.status);
        
        console.log(`💊 Pill: ${data.status} (Paid)`);
        
        // We set dataChanged to false because handleAltheaPayout already saved it
        dataChanged = false; 
        // Force a UI refresh though
        updateUI();
    }

    // ------------------------------------
    // 3. PROTOCOL: FLOW
    // ------------------------------------
    if (data.action === 'flo_log_flow') {
        db[todayKey].flow = data.value; 
        
        // PAYOUT
        if (!dayData.rewards) dayData.rewards = {};
        if (!dayData.rewards['FLOW']) {
            payPrestige(300, `Alexa Log: Flow (${data.value})`);
            dayData.rewards['FLOW'] = true;
        }

        console.log(`🩸 Flow: ${data.value}`);
        dataChanged = true;
    }

    // ------------------------------------
    // 4. PROTOCOL: SYMPTOMS
    // ------------------------------------
    if (data.action === 'flo_log_symptoms') {
        if (!dayData.symptoms) dayData.symptoms = [];
        
        let rawText = data.value.toUpperCase(); 

        if (rawText === 'EVERYTHING IS FINE') {
            dayData.symptoms = ['EVERYTHING IS FINE'];
        } else {
            dayData.symptoms = dayData.symptoms.filter(s => s !== 'EVERYTHING IS FINE');
            let cleanText = rawText.toLowerCase();
            const fillers = ["i have ", "i feel ", "i am ", "feeling ", "experiencing ", "a ", "an "];
            fillers.forEach(word => { cleanText = cleanText.split(word).join(""); });
            
            const parts = cleanText.split(/ and |, /);
            parts.forEach(p => {
                const sym = p.trim().toUpperCase();
                if (sym.length > 2 && !dayData.symptoms.includes(sym)) {
                    dayData.symptoms.push(sym);
                }
            });
        }
        
        // PAYOUT
        if (!dayData.rewards) dayData.rewards = {};
        if (!dayData.rewards['SYMPTOMS']) {
            payPrestige(300, "Alexa Log: Symptoms info");
            dayData.rewards['SYMPTOMS'] = true;
        }

        dataChanged = true;
    }

    // ------------------------------------
    // 5. PROTOCOL: MEDICINE
    // ------------------------------------
    if (data.action === 'flo_log_medicine') {
        if (!dayData.medicine) dayData.medicine = [];
        
        let rawMed = data.value.toUpperCase();
        ["JUST ", " TOOK", "I TOOK ", "YES "].forEach(w => rawMed = rawMed.replace(w, ""));
        rawMed = rawMed.trim();

        if (rawMed.length > 2 && !dayData.medicine.includes(rawMed)) {
            dayData.medicine.push(rawMed);
        }
        
        // PAYOUT
        if (!dayData.rewards) dayData.rewards = {};
        if (!dayData.rewards['MEDICINE']) {
            payPrestige(300, "Alexa Log: Medicine");
            dayData.rewards['MEDICINE'] = true;
        }

        dataChanged = true;
    }

    // ------------------------------------
    // 6. PROTOCOL: NOTES
    // ------------------------------------
    if (data.action === 'flo_log_notes') {
        let newNote = data.value;
        if (newNote.toLowerCase().startsWith("yes ")) newNote = newNote.substring(4);
        
        if (dayData.notes) {
            dayData.notes += `. ${newNote}`;
        } else {
            dayData.notes = newNote;
        }
        
        // PAYOUT (Checks the 'isPaidToday' logic manually here)
        if (!dayData.rewards) dayData.rewards = {};
        if (!dayData.rewards['NOTES']) {
            payPrestige(500, "Alexa Log: Notes");
            dayData.rewards['NOTES'] = true;
        }

        dataChanged = true;
    }

    // ------------------------------------
    // 7. NEW PROTOCOLS: TEMP, DISCHARGE, ACTIVITY
    // ------------------------------------
    if (data.action === 'flo_log_temp') {
        db[todayKey].temp = data.value + "°C"; 
        
        // PAYOUT & STREAK
        if (!dayData.rewards) dayData.rewards = {};
        if (!dayData.rewards['TEMP']) {
            payPrestige(200, `Basal Temp: ${data.value}°C`);
            dayData.rewards['TEMP'] = true;
            
            db.tempStreak = (db.tempStreak || 0) + 1;
            checkGenericStreak('TEMP', db.tempStreak);
        }

        dataChanged = true;
    }

    if (data.action === 'flo_log_discharge') {
        db[todayKey].discharge = data.value.toUpperCase();
        
        // PAYOUT & STREAK
        if (!dayData.rewards) dayData.rewards = {};
        if (!dayData.rewards['DISCHARGE']) {
            payPrestige(200, `Discharge Log: ${data.value}`);
            dayData.rewards['DISCHARGE'] = true;
            
            db.dischargeStreak = (db.dischargeStreak || 0) + 1;
            checkGenericStreak('DISCHARGE', db.dischargeStreak);
        }

        dataChanged = true;
    }

    if (data.action === 'flo_log_activity') {
        db[todayKey].activity = data.value.toUpperCase();
        
        // PAYOUT & STREAK
        if (!dayData.rewards) dayData.rewards = {};
        if (!dayData.rewards['ACTIVITY']) {
            payPrestige(200, `Activity Log: ${data.value}`);
            dayData.rewards['ACTIVITY'] = true;
            
            db.activityStreak = (db.activityStreak || 0) + 1;
            if(db.activityStreak > 30) db.activityStreak = 1; 
            checkGenericStreak('ACTIVITY', db.activityStreak);
        }

        dataChanged = true;
    }

    // ------------------------------------
    // 8. GENERAL MOOD LOGGING
    // ------------------------------------
    if (data.action === 'flo_log_mood') {
        if (!dayData.mood) {
            dayData.mood = [];
        } else if (!Array.isArray(dayData.mood)) {
            dayData.mood = [dayData.mood];
        }

        const newMood = data.value.toUpperCase();
        if (!dayData.mood.includes(newMood)) {
            dayData.mood.push(newMood);
            
            // PAYOUT & STREAK
            if (!dayData.rewards) dayData.rewards = {};
            if (!dayData.rewards['MOOD']) {
                payPrestige(250, `Alexa Mood: ${newMood}`);
                dayData.rewards['MOOD'] = true;

                db.moodStreak = (db.moodStreak || 0) + 1;
                if(db.moodStreak > 30) db.moodStreak = 1; 
                checkGenericStreak('MOOD', db.moodStreak);
            }
            
            dataChanged = true;
        }
    }

    // ------------------------------------
    // 🏁 SAVE & REFRESH
    // ------------------------------------
    if (dataChanged) {
        localStorage.setItem(APP_KEY, JSON.stringify(db));
        if (typeof syncToCloud === 'function') syncToCloud();
        
        // We force current date to today to see changes immediately
        currentDate = new Date(); 
        if (typeof updateUI === 'function') updateUI();
        if (typeof updateAlexaState === 'function') updateAlexaState();
    }

    // Cleanup
    setTimeout(() => { alexaRef.set(null); }, 2000);
});

// ==========================================
// 🧠 ALEXA BRAIN SYNC (PRECISE MATCH)
// ==========================================
function updateAlexaState() {
    const db = JSON.parse(localStorage.getItem(APP_KEY)) || {};
    
    // 1. Get Current Context
    let currentDay = getCycleDay(currentDate);
    const dateKey = getLocalKey(currentDate);
    const dayData = db[dateKey] || {}; 
    
    // 2. Determine Phase (Matches your 'updatePhaseVisuals' logic 1:1)
    let currentPhase = "Luteal"; 
    
    // RULE 1: MENSTRUAL (Days 1-5 OR Active Override)
    // We changed this from 3 to 5 to match your CSS themes
    if (currentDay <= 5 || db.isPeriodActive || dayData.isMenstrual) {
        currentPhase = "Menstrual";
    } 
    // RULE 2: FOLLICULAR (Days 6-12)
    else if (currentDay >= 6 && currentDay <= 12) {
        currentPhase = "Follicular";
    } 
    // RULE 3: OVULATION (Days 13-16)
    else if (currentDay >= 13 && currentDay <= 16) {
        currentPhase = "Ovulation";
    }
    // RULE 4: LUTEAL (Days 17-28+)
    else {
        currentPhase = "Luteal";
    }

    // 3. Calculate Predictions (The "Crystal Ball")
    const CYCLE_LENGTH = 28;
    
    // A. Next Period (Day 1 of next cycle)
    const daysToPeriod = (CYCLE_LENGTH - currentDay) + 1;
    
    // B. Next Ovulation (Target: Day 13)
    let daysToOvulation = 0;
    if (currentDay < 13) daysToOvulation = 13 - currentDay;
    else daysToOvulation = (CYCLE_LENGTH - currentDay) + 13; // Next cycle

    // C. Next Follicular (Target: Day 6)
    // Note: Follicular technically starts after period (Day 6 in your logic)
    let daysToFollicular = 0;
    if (currentDay < 6) daysToFollicular = 6 - currentDay;
    else daysToFollicular = (CYCLE_LENGTH - currentDay) + 6;

    // D. End of Luteal (Technically same as days to period)
    const daysToLutealEnd = (CYCLE_LENGTH - currentDay);

    // 4. Publish to Firebase
    if (typeof dbCloud !== 'undefined') {
        dbCloud.ref('alexa_flo_state').set({
            phase: currentPhase,
            day: currentDay,
            daysToPeriod: daysToPeriod,
            daysToOvulation: daysToOvulation,
            daysToFollicular: daysToFollicular,
            daysToLutealEnd: daysToLutealEnd,
            lastUpdate: Date.now()
        });
        console.log(`📡 Alexa Sync: Day ${currentDay} (${currentPhase})`);
    }
}


