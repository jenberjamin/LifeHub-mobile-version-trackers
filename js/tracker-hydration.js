// --- LIFEHUB CORE: HYDRATION STATION (CONSOLIDATED LEDGER) ---

// 1. CONFIGURATION
const firebaseConfig = {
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
if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const db = firebase.database();

// SETTINGS & RATES
const BASE_GOAL = 100; // oz
const WORKOUT_BONUS = 24; // oz

const RATES = {
    PER_OZ: 10,           // Base Rate
    FIRST_SIP_MULT: 2.5,  // 4am-8am Multiplier (25 pts/oz)
    COMPLETION: 1000,     // Bonus
    DROUGHT_FINE: -500,   // Tax
    DROUGHT_LIMIT: 40,    // Limit
    STREAK_7: 5000,       
    STREAK_30: 25000      
};

// STATE
let activeDate = new Date().toISOString().split('T')[0];
let currentGoal = BASE_GOAL;
let isWorkoutDay = false;
let activeListener = null;

let activeDayData = {
    amount: 0,
    totalWage: 0,        // Tracks total points earned today
    ledgerId: null,      // The ID of today's ONE transaction receipt
    logs: [],
    rewardClaimed: false,
    droughtPenaltyApplied: false,
    bonuses: {           // Track which specific bonuses are active
        completion: false,
        streak7: false,
        streak30: false
    }
};

// --- DOM LOADED ---
document.addEventListener('DOMContentLoaded', () => {
    // 1. Set Date Picker to Today
    const dateInput = document.getElementById('logDate');
    dateInput.value = activeDate;

    // 2. Add Listener for Date Change
    dateInput.addEventListener('change', (e) => {
        activeDate = e.target.value;
        switchDateListener(activeDate);
    });

    // 3. Initial Load
    switchDateListener(activeDate);
    loadHistoryChart();
    
    // 4. Audit Yesterday (Drought Check)
    auditYesterday();
});

// --- CORE LOGIC ---

function switchDateListener(dateStr) {
    if (activeListener) db.ref('hydration_logs/' + activeListener).off();
    
    activeListener = dateStr;
    const logRef = db.ref('hydration_logs/' + dateStr);

    logRef.on('value', (snapshot) => {
        const data = snapshot.val();
        
        if (data) {
            activeDayData.amount = data.total || 0;
            activeDayData.totalWage = data.totalWage || 0;
            activeDayData.ledgerId = data.ledgerId || null;
            activeDayData.logs = data.logs || [];
            activeDayData.rewardClaimed = data.rewardClaimed || false;
            activeDayData.droughtPenaltyApplied = data.droughtPenaltyApplied || false;
            
            // Load Bonus States
            activeDayData.bonuses = data.bonuses || { completion: false, streak7: false, streak30: false };
            
            isWorkoutDay = data.workoutMode || false;
            document.getElementById('workoutToggle').checked = isWorkoutDay;
        } else {
            // New Day
            resetDayState();
        }

        recalcGoal();
        updateUI();
    });
}

function resetDayState() {
    activeDayData = { 
        amount: 0, 
        totalWage: 0, 
        ledgerId: null,
        logs: [], 
        rewardClaimed: false, 
        droughtPenaltyApplied: false,
        bonuses: { completion: false, streak7: false, streak30: false }
    };
    isWorkoutDay = false;
    document.getElementById('workoutToggle').checked = false;
}

function toggleWorkoutMode() {
    isWorkoutDay = document.getElementById('workoutToggle').checked;
    recalcGoal();
    saveToCloud(activeDate); 
    updateUI();
}

function recalcGoal() {
    currentGoal = isWorkoutDay ? (BASE_GOAL + WORKOUT_BONUS) : BASE_GOAL;
}

// 1. ADD WATER (WITH FIRST SIP LOGIC)
window.addWater = function(amount) {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const currentHour = now.getHours();

    // A. FIRST SIP CHECK (4am - 8am)
    let multiplier = 1;
    let type = "Standard";
    
    if (currentHour >= 4 && currentHour < 8) {
        multiplier = RATES.FIRST_SIP_MULT;
        type = "First Sip";
    }

    // B. Calculate Wage for this specific sip
    const basePts = amount * RATES.PER_OZ;
    const totalSipWage = basePts * multiplier;

    // C. Update State
    activeDayData.amount += amount;
    activeDayData.totalWage += totalSipWage;
    
    if (!activeDayData.logs) activeDayData.logs = [];
    activeDayData.logs.push({ amount: amount, time: timeStr, type: type, wage: totalSipWage });

    // D. INSTANT PAY (Increment Balance)
    // We strictly add the NEW money to the bank balance
    incrementBankBalance(totalSipWage);

    // E. UPDATE THE CONSOLIDATED RECEIPT
    updateConsolidatedReceipt();

    saveToCloud(activeDate);
    
    // Feedback
    if(type === "First Sip") {
        console.log(`⚡ FIRST SIP BONUS ACTIVE! ${amount}oz = ${totalSipWage} pts`);
    }
}

window.addCustomWater = function() {
    const input = document.getElementById('customAmount');
    const amount = parseInt(input.value);
    if (amount && amount > 0) {
        addWater(amount);
        input.value = ''; 
    }
}

// --- FIREBASE SYNC ---

function saveToCloud(dateStr) {
    // Check Rewards before saving state
    checkRewards(dateStr);

    db.ref('hydration_logs/' + dateStr).set({
        total: activeDayData.amount,
        totalWage: activeDayData.totalWage, // Save the cumulative wage
        ledgerId: activeDayData.ledgerId,   // Keep track of the receipt ID
        logs: activeDayData.logs,
        workoutMode: isWorkoutDay,
        rewardClaimed: activeDayData.rewardClaimed,
        droughtPenaltyApplied: activeDayData.droughtPenaltyApplied,
        bonuses: activeDayData.bonuses
    });
}

// --- REWARDS SYSTEM ---

function checkRewards(dateStr) {
    let newMoney = 0;

    // 1. COMPLETION CHECK
    if (!activeDayData.bonuses.completion && activeDayData.amount >= currentGoal) {
        activeDayData.bonuses.completion = true;
        activeDayData.rewardClaimed = true; // Legacy flag, kept for safety
        
        newMoney += RATES.COMPLETION;
        activeDayData.totalWage += RATES.COMPLETION;
        
        alert(`💧 GOAL MET! \n+${RATES.COMPLETION} Pts.`);
        
        // Check streaks only when goal is met
        checkStreaks(dateStr);
    }

    // If we unlocked new money, pay it and update receipt
    if (newMoney > 0) {
        incrementBankBalance(newMoney);
        updateConsolidatedReceipt();
    }
}

function checkStreaks(dateStr) {
    db.ref('hydration_logs').once('value').then((snapshot) => {
        const data = snapshot.val() || {};
        let streak = 0;
        let checkDate = new Date(dateStr);
        
        for (let i = 0; i < 60; i++) {
            const dStr = checkDate.toISOString().split('T')[0];
            const entry = data[dStr];
            
            const dayGoal = (entry && entry.workoutMode) ? (BASE_GOAL + WORKOUT_BONUS) : BASE_GOAL;
            const total = (entry) ? entry.total : 0;
            
            // Streak condition: Data exists AND goal met
            // (Current day counts because we just verified it in checkRewards)
            if (dStr === dateStr || (entry && total >= dayGoal)) {
                streak++;
                checkDate.setDate(checkDate.getDate() - 1);
            } else {
                break; 
            }
        }
        
        console.log("Streak Check: " + streak);
        
        let streakMoney = 0;
        let msg = "";

        // 7 Day Streak
        if (streak > 0 && streak % 7 === 0 && !activeDayData.bonuses.streak7) {
            activeDayData.bonuses.streak7 = true;
            streakMoney += RATES.STREAK_7;
            msg += `\n🌴 OASIS BONUS (+${RATES.STREAK_7})`;
        }

        // 30 Day Streak
        if (streak > 0 && streak % 30 === 0 && !activeDayData.bonuses.streak30) {
            activeDayData.bonuses.streak30 = true;
            streakMoney += RATES.STREAK_30;
            msg += `\n💎 PURE BONUS (+${RATES.STREAK_30})`;
        }

        if (streakMoney > 0) {
            activeDayData.totalWage += streakMoney;
            incrementBankBalance(streakMoney);
            updateConsolidatedReceipt();
            alert(`STREAK MILESTONE REACHED! ${msg}`);
            // Save again to persist bonus flags
            db.ref('hydration_logs/' + dateStr + '/bonuses').set(activeDayData.bonuses);
            db.ref('hydration_logs/' + dateStr + '/totalWage').set(activeDayData.totalWage);
        }
    });
}

// --- BANKING ENGINE (CONSOLIDATED) ---

function incrementBankBalance(amount) {
    if (amount === 0) return;
    const balanceRef = db.ref('prestige_system/balance');
    const netWorthRef = db.ref('prestige_system/net_worth');

    // Just update the numbers. The receipt is handled separately.
    balanceRef.transaction(current => (current || 0) + amount);
    if (amount > 0) {
        netWorthRef.transaction(current => (current || 0) + amount);
    }
}

function updateConsolidatedReceipt() {
    // 1. Construct the Description string
    let desc = `${activeDayData.amount} oz`; // Start with volume
    
    if (activeDayData.bonuses.completion) {
        desc += " + Completion";
    }
    if (activeDayData.bonuses.streak7) {
        desc += " + 7 Day Streak";
    }
    if (activeDayData.bonuses.streak30) {
        desc += " + 30 Day Streak";
    }

    // 2. Prepare Transaction Data
    const txData = {
        amount: activeDayData.totalWage, // The cumulative daily total
        description: desc,
        source: "HYDRATION TRACKER",     // Updated Name
        timestamp: firebase.database.ServerValue.TIMESTAMP
    };

    // 3. Update or Create
    const txListRef = db.ref('prestige_system/transactions');

    if (activeDayData.ledgerId) {
        // UPDATE Existing
        db.ref('prestige_system/transactions/' + activeDayData.ledgerId).update({
            amount: activeDayData.totalWage,
            description: desc,
            timestamp: firebase.database.ServerValue.TIMESTAMP // Keep bumping time so it stays at top? Or keep original?
            // Let's bump time so it shows as "Recent Activity"
        });
    } else {
        // CREATE New
        const newRef = txListRef.push();
        activeDayData.ledgerId = newRef.key;
        newRef.set(txData);
    }
}

// --- DROUGHT TAX (Audit Yesterday) ---
function auditYesterday() {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    const yStr = yesterday.toISOString().split('T')[0];
    
    db.ref('hydration_logs/' + yStr).once('value').then((snapshot) => {
        const data = snapshot.val();
        // If logged < 40oz and NO tax applied yet
        if (data && !data.droughtPenaltyApplied) {
            const total = data.total || 0;
            if (total < RATES.DROUGHT_LIMIT) {
                // Apply Tax
                db.ref('prestige_system/balance').transaction(c => (c || 0) + RATES.DROUGHT_FINE);
                
                // Write SEPARATE tax receipt (Droughts get their own nasty line item)
                db.ref('prestige_system/transactions').push({
                    amount: RATES.DROUGHT_FINE,
                    description: `Drought Tax (${yStr}: ${total}oz)`,
                    source: "HYDRATION TRACKER",
                    timestamp: firebase.database.ServerValue.TIMESTAMP
                });

                // Mark applied
                db.ref('hydration_logs/' + yStr + '/droughtPenaltyApplied').set(true);
                alert(`⚠️ DROUGHT TAX APPLIED\nYesterday's Intake: ${total}oz\nFine: ${RATES.DROUGHT_FINE} Pts`);
            }
        }
    });
}


// --- UI & CHART ---

function updateUI() {
    document.getElementById('currentIntake').innerText = activeDayData.amount;
    document.getElementById('goalIntake').innerText = currentGoal;
    
    const percentage = Math.min((activeDayData.amount / currentGoal) * 100, 100);
    document.getElementById('percentDisplay').innerText = Math.round(percentage) + '%';
    document.getElementById('waterWave').style.height = percentage + '%';

    const list = document.getElementById('waterHistory');
    list.innerHTML = '';
    
    if (activeDayData.logs) {
        activeDayData.logs.slice().reverse().forEach(log => {
            const div = document.createElement('div');
            div.className = 'history-item';
            
            // Check if it was a First Sip to add a little icon/indicator?
            let icon = "";
            if(log.type === "First Sip") icon = "⚡";
            
            div.innerHTML = `
                <span>+${log.amount} oz ${icon}</span>
                <span class="time-stamp">${log.time}</span>
            `;
            list.appendChild(div);
        });
    }
}

function loadHistoryChart() {
    const chartContainer = document.getElementById('hydrationChart');
    const historyRef = db.ref('hydration_logs');

    historyRef.on('value', (snapshot) => {
        chartContainer.innerHTML = '';
        const data = snapshot.val() || {};
        
        const last7Days = [];
        let streak = 0;
        
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const dateStr = d.toISOString().split('T')[0];
            const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short' });
            
            const entry = data[dateStr];
            const val = entry ? entry.total : 0;
            const target = (entry && entry.workoutMode) ? (BASE_GOAL + WORKOUT_BONUS) : BASE_GOAL;
            
            last7Days.push({ day: dayLabel, val: val, target: target });

            if (val >= target) streak++; 
        }

        last7Days.forEach(day => {
            const heightPct = Math.min((day.val / day.target) * 100, 100); 
            const group = document.createElement('div');
            group.className = 'bar-group';
            group.innerHTML = `
                <div class="water-bar" style="height: ${heightPct}%" title="${day.val} / ${day.target} oz"></div>
                <div class="bar-label">${day.day}</div>
            `;
            chartContainer.appendChild(group);
        });

        document.getElementById('streakDisplay').innerText = streak + " Days";
    });
}


// --- MODAL LOGIC (PERSISTED) ---
window.openHistoryModal = function() {
    const modal = document.getElementById('historyModal');
    const container = document.getElementById('fullHistoryList');
    container.innerHTML = '<div style="text-align:center; padding:20px; opacity:0.5;">Loading Archive...</div>';
    modal.classList.add('active');

    db.ref('hydration_logs').once('value').then((snapshot) => {
        const data = snapshot.val();
        container.innerHTML = ''; 
        if (!data) { container.innerHTML = '<div style="text-align:center;">No records.</div>'; return; }

        const historyArray = Object.entries(data).map(([date, info]) => {
            const dailyGoal = info.workoutMode ? (BASE_GOAL + WORKOUT_BONUS) : BASE_GOAL;
            return {
                date: date,
                total: info.total || 0,
                goal: dailyGoal,
                metGoal: (info.total >= dailyGoal)
            };
        });
        historyArray.sort((a, b) => new Date(b.date) - new Date(a.date));

        historyArray.forEach(day => {
            const row = document.createElement('div');
            row.className = 'history-row-compact';
            const statusIcon = day.metGoal ? '★' : ''; 
            row.innerHTML = `
                <div>
                    <div class="h-date">${day.date}</div>
                    <div class="h-meta">${day.metGoal ? 'Goal Met' : 'Incomplete'} ${statusIcon}</div>
                </div>
                <div style="text-align:right;">
                    <div class="h-total">${day.total} oz</div>
                    <div class="h-meta">Target: ${day.goal}</div>
                </div>
            `;
            container.appendChild(row);
        });
    });
}
window.closeHistoryModal = function() { document.getElementById('historyModal').classList.remove('active'); }
document.getElementById('historyModal').addEventListener('click', (e) => {
    if (e.target === document.getElementById('historyModal')) window.closeHistoryModal();
});


// ==========================================
// 🚀 ALEXA REAL-TIME LISTENER
// ==========================================
const alexaRef = db.ref('alexa_updates');

alexaRef.on('value', (snapshot) => {
    const data = snapshot.val();
    if (!data) return;

    // LISTEN FOR WATER COMMAND
    if (data.action === 'add_water' && data.amount) {
        console.log(`💧 Alexa adding ${data.amount} oz`);
        
        // Call your existing function!
        addWater(data.amount);

        // CLEANUP
        // We clear the command fast so it doesn't add twice
        setTimeout(() => {
            alexaRef.set(null);
        }, 2000);
    }
});
