// Setup Chart.js Defaults
Chart.defaults.color = '#94a3b8';
Chart.defaults.font.family = "'Outfit', sans-serif";

// Get standard colors from CSS variables
const style = getComputedStyle(document.body);
const colors = {
    primary: style.getPropertyValue('--primary').trim() || '#10b981',
    secondary: style.getPropertyValue('--secondary').trim() || '#3b82f6',
    border: style.getPropertyValue('--border').trim() || '#2e3342',
    bgPanel: style.getPropertyValue('--bg-panel').trim() || '#181b21',
    warning: style.getPropertyValue('--warning').trim() || '#f59e0b',
    danger: style.getPropertyValue('--danger').trim() || '#ef4444'
};

let appState = null;
let currentEnvMultiplier = 1.0; // To mock different data sizes based on environment
let trendChartInstance = null;
let doughnutChartInstance = null;

// Routing and fetching data
async function initApp() {
    setupNavigation();

    try {
        const response = await fetch('./data.json');
        appState = await response.json();
        updateDashboardKPIs();
        renderTable();
        initTrendChart();
        initDoughnutChart();
        setupActionButtons();
        setupFiltersAndExport();
        setupSettings();
    } catch (e) {
        console.error("Failed to load data.json", e);
        // Load default/static fallback if fetch fails
        initTrendChart();
        initDoughnutChart();
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}

function setupNavigation() {
    const navItems = document.querySelectorAll('.nav-item');
    const viewSections = document.querySelectorAll('.view-section');

    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();

            // Remove active from all nav
            navItems.forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');

            // Hide all views
            viewSections.forEach(section => section.style.display = 'none');

            // Show target view
            const targetId = item.getAttribute('data-target');
            if (targetId) {
                document.getElementById(targetId).style.display = 'block';
            }
        });
    });
}

function updateDashboardKPIs() {
    if (!appState) return;
    const kpis = appState.kpis;

    // Assigning to specific elements assuming same DOM order, could be improved by ID
    const costCards = document.querySelectorAll('.kpi-card');
    if (costCards.length > 0) {
        let val = kpis.totalCost * currentEnvMultiplier;
        costCards[0].querySelector('.kpi-value').innerText = '$' + val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

        // Bonus styling for positive/negative trends
        const trendEl = costCards[0].querySelector('.kpi-trend');
        trendEl.innerHTML = `<i class="fa-solid fa-arrow-${kpis.totalCostTrend < 0 ? 'down' : 'up'}"></i> ${Math.abs(kpis.totalCostTrend)}% vs start`;
    }

    if (costCards.length > 1) {
        let val = kpis.totalCarbon * currentEnvMultiplier;
        costCards[1].querySelector('.kpi-value').innerHTML = val.toFixed(1) + ' <span class="unit">mtCO2e</span>';

        const trendEl = costCards[1].querySelector('.kpi-trend');
        trendEl.innerHTML = `<i class="fa-solid fa-arrow-${kpis.totalCarbonTrend < 0 ? 'down' : 'up'}"></i> ${Math.abs(kpis.totalCarbonTrend)}% vs start`;
    }
}

function renderTable() {
    if (!appState || !appState.resources) return;
    const tbody = document.getElementById('resource-table-body');
    if (!tbody) return;

    tbody.innerHTML = '';
    appState.resources.forEach(res => {
        const cost = (res.cost * currentEnvMultiplier).toFixed(2);
        const badgeClass = res.status.toLowerCase() === 'running' || res.status.toLowerCase() === 'active' ? 'active' : 'stopped';

        tbody.innerHTML += `
            <tr>
                <td>${res.name}</td>
                <td>${res.type}</td>
                <td>${res.region}</td>
                <td>$${cost}</td>
                <td><span class="badge ${badgeClass}">${res.status}</span></td>
            </tr>
        `;
    });
}

function setupActionButtons() {
    const buttons = document.querySelectorAll('.rec-card .btn');
    buttons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            const card = e.target.closest('.rec-card');
            if (!card) return;

            // Look for cost and carbon in the card text
            const textHTML = card.innerHTML;
            let costSavings = 0;
            let carbonSavings = 0;

            const costMatch = textHTML.match(/\$([\d]+)/);
            if (costMatch) costSavings = parseInt(costMatch[1]);

            const carbonMatch = textHTML.match(/-([\d\.]+)\s*mtCO2e/);
            if (carbonMatch) carbonSavings = parseFloat(carbonMatch[1]);

            applySavings(costSavings, carbonSavings);

            // Visual feedback
            btn.innerText = "Applied";
            btn.classList.add('btn-primary');
            btn.classList.remove('btn-outline');
            btn.disabled = true;
            card.style.opacity = '0.5';
        });
    });
}

function applySavings(cost, carbon) {
    if (!appState) return;

    appState.kpis.totalCost -= cost;
    appState.kpis.totalCarbon -= carbon;
    appState.kpis.totalCarbon = Math.max(0, appState.kpis.totalCarbon).toFixed(1);

    const lastIdx = appState.monthlyOverview.costs.length - 1;
    appState.monthlyOverview.costs[lastIdx] -= cost;
    appState.monthlyOverview.emissions[lastIdx] -= carbon;

    updateDashboardKPIs();
    initTrendChart(); // redraw
}

function setupFiltersAndExport() {
    const envPicker = document.getElementById('env-picker');
    const exportBtn = document.getElementById('export-btn');

    if (envPicker) {
        envPicker.addEventListener('change', (e) => {
            const val = e.target.value;
            // Mock multipliers
            if (val === 'aws') currentEnvMultiplier = 0.6;
            else if (val === 'azure') currentEnvMultiplier = 0.3;
            else if (val === 'gcp') currentEnvMultiplier = 0.1;
            else currentEnvMultiplier = 1.0;

            updateDashboardKPIs();
            renderTable();
            initTrendChart();
            initDoughnutChart();
        });
    }

    const searchInput = document.getElementById('global-search');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const term = e.target.value.toLowerCase();

            // Search in Resource table rows
            document.querySelectorAll('.data-table tbody tr').forEach(row => {
                row.style.display = row.innerText.toLowerCase().includes(term) ? '' : 'none';
            });

            // Search in Region cards
            document.querySelectorAll('#view-regions .kpi-card').forEach(card => {
                card.style.display = card.innerText.toLowerCase().includes(term) ? '' : 'none';
            });

            // Search in Optimization cards
            document.querySelectorAll('.rec-card').forEach(card => {
                card.style.display = card.innerText.toLowerCase().includes(term) ? '' : 'none';
            });
        });
    }

    if (exportBtn) {
        exportBtn.addEventListener('click', () => {
            let csvContent = "Date,Cost($),Emissions(mtCO2e)\n";

            if (!appState) {
                // Fallback mock data if fetch failed (opened via file://)
                csvContent += "Jan,15200.00,5.60\nFeb,14800.00,5.40\nMar,15500.00,5.80\n";
            } else {
                csvContent += appState.monthlyOverview.labels.map((label, idx) => {
                    const c = (appState.monthlyOverview.costs[idx] * currentEnvMultiplier).toFixed(2);
                    const e = (appState.monthlyOverview.emissions[idx] * currentEnvMultiplier).toFixed(2);
                    return `${label},${c},${e}`;
                }).join('\n');
            }

            // Using Blob instead of data URI for reliable cross-browser downloading
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.setAttribute("href", url);
            link.setAttribute("download", "eco_ops_report.csv");
            link.style.visibility = 'hidden';

            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        });
    }
}

function setupSettings() {
    const saveBtn = document.getElementById('save-settings-btn');
    if (!saveBtn) return;

    // Load existing settings if any
    const savedProvider = localStorage.getItem('ecoOps_provider');
    const savedApiKey = localStorage.getItem('ecoOps_apikey');
    const savedBudget = localStorage.getItem('ecoOps_budget');
    const savedCarbon = localStorage.getItem('ecoOps_carbon');

    if (savedProvider) document.getElementById('setting-provider').value = savedProvider;
    if (savedApiKey) document.getElementById('setting-apikey').value = savedApiKey;
    if (savedBudget) document.getElementById('setting-budget').value = savedBudget;
    if (savedCarbon) {
        if (savedCarbon === 'strict') document.getElementById('setting-carbon-strict').checked = true;
        else document.getElementById('setting-carbon-standard').checked = true;
    }

    // Bind Save Action
    saveBtn.addEventListener('click', () => {
        const provider = document.getElementById('setting-provider').value;
        const apiKey = document.getElementById('setting-apikey').value;
        const budget = document.getElementById('setting-budget').value;
        const carbonMode = document.getElementById('setting-carbon-strict').checked ? 'strict' : 'standard';

        localStorage.setItem('ecoOps_provider', provider);
        localStorage.setItem('ecoOps_apikey', apiKey);
        localStorage.setItem('ecoOps_budget', budget);
        localStorage.setItem('ecoOps_carbon', carbonMode);

        // Show success state
        const originalText = saveBtn.innerHTML;
        saveBtn.innerHTML = '<i class="fa-solid fa-check"></i> Settings Saved!';
        saveBtn.style.backgroundColor = 'var(--primary)';
        saveBtn.style.boxShadow = '0 0 10px var(--primary-glow)';

        setTimeout(() => {
            saveBtn.innerHTML = originalText;
            saveBtn.style.boxShadow = '';
        }, 2000);
    });
}

function initTrendChart() {
    const ctx = document.getElementById('trendChart').getContext('2d');

    const labels = appState ? appState.monthlyOverview.labels : ['Jan', 'Feb', 'Mar'];
    let costs = appState ? appState.monthlyOverview.costs : [15200, 14800, 15500];
    let emissions = appState ? appState.monthlyOverview.emissions : [5.6, 5.4, 5.8];

    // Apply env multiplier
    costs = costs.map(v => v * currentEnvMultiplier);
    emissions = emissions.map(v => v * currentEnvMultiplier);

    const costGradient = ctx.createLinearGradient(0, 0, 0, 400);
    costGradient.addColorStop(0, 'rgba(59, 130, 246, 0.2)');
    costGradient.addColorStop(1, 'rgba(59, 130, 246, 0)');

    const emissionGradient = ctx.createLinearGradient(0, 0, 0, 400);
    emissionGradient.addColorStop(0, 'rgba(16, 185, 129, 0.2)');
    emissionGradient.addColorStop(1, 'rgba(16, 185, 129, 0)');

    if (trendChartInstance) trendChartInstance.destroy();

    trendChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Cloud Cost ($)',
                    data: costs,
                    borderColor: colors.secondary,
                    backgroundColor: costGradient,
                    borderWidth: 2,
                    tension: 0.4,
                    fill: true,
                    yAxisID: 'y'
                },
                {
                    label: 'Carbon Emissions (mtCO2e)',
                    data: emissions,
                    borderColor: colors.primary,
                    backgroundColor: emissionGradient,
                    borderWidth: 2,
                    tension: 0.4,
                    fill: true,
                    yAxisID: 'y1'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            plugins: {
                legend: {
                    position: 'top',
                    labels: { usePointStyle: true, padding: 20 }
                },
                tooltip: {
                    backgroundColor: colors.bgPanel,
                    titleColor: '#fff',
                    bodyColor: '#fff',
                    borderColor: colors.border,
                    borderWidth: 1,
                    padding: 12
                }
            },
            scales: {
                x: {
                    grid: { color: colors.border, drawBorder: false }
                },
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    grid: { color: colors.border, drawBorder: false },
                    ticks: { callback: function (value) { return '$' + value / 1000 + 'k'; } }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    grid: { drawOnChartArea: false },
                    ticks: { callback: function (value) { return value + ' mt'; } }
                }
            }
        }
    });
}

function initDoughnutChart() {
    const ctx = document.getElementById('doughnutChart').getContext('2d');

    if (doughnutChartInstance) doughnutChartInstance.destroy();

    const labels = appState ? appState.services.labels : ['Compute (EC2)', 'Database (RDS)', 'Storage (S3)', 'Networking'];
    let data = appState ? appState.services.values : [45, 25, 20, 10];

    // Vary the doughnut distribution slightly depending on environment just for effect
    if (currentEnvMultiplier === 0.6) data = [50, 20, 20, 10];
    else if (currentEnvMultiplier === 0.3) data = [40, 30, 20, 10];
    else if (currentEnvMultiplier === 0.1) data = [30, 30, 30, 10];

    doughnutChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: data,
                backgroundColor: [
                    colors.primary,
                    colors.secondary,
                    colors.warning,
                    '#8b5cf6'
                ],
                borderWidth: 0,
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '75%',
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { usePointStyle: true, padding: 20 }
                },
                tooltip: {
                    backgroundColor: colors.bgPanel,
                    bodyColor: '#fff',
                    borderColor: colors.border,
                    borderWidth: 1,
                    callbacks: {
                        label: function (context) { return ` ${context.label}: ${context.raw}%`; }
                    }
                }
            }
        }
    });
}
