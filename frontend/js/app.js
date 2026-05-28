const API_BASE = 'http://localhost:5001/api/v1/audit';

let chart = null;
let rawData = null;
let currentNodes = [];
let currentLinks = [];
let highlightedNodes = new Set();
let blinkTimer = null;
let currentFocusNode = null;

const nodeColorMap = {
    user: {
        normal: '#3b82f6',
        emphasis: '#60a5fa'
    },
    ip: {
        normal: '#10b981',
        emphasis: '#34d399'
    },
    extreme: {
        normal: '#ef4444',
        emphasis: '#f87171'
    }
};

const highlightColor = {
    normal: '#fbbf24',
    emphasis: '#fcd34d'
};

function initChart() {
    const chartDom = document.getElementById('topologyChart');
    chart = echarts.init(chartDom, 'dark');

    window.addEventListener('resize', () => {
        chart.resize();
    });

    chart.on('click', handleNodeClick);
}

function handleNodeClick(params) {
    if (params.dataType === 'node') {
        showNodeDetail(params.data);
    }
}

function showNodeDetail(nodeData) {
    const detailPanel = document.getElementById('detailPanel');
    const detailContent = document.getElementById('detailContent');

    const relatedLinks = currentLinks.filter(
        link => link.source === nodeData.id || link.target === nodeData.id
    );

    const riskClass = nodeData.risk === 'extreme' ? 'risk-extreme' : '';
    const riskText = nodeData.risk === 'extreme' ? '极度危险' : '正常';

    let html = `
        <div class="detail-item">
            <span class="detail-label">节点ID:</span>
            <span class="detail-value">${nodeData.name}</span>
        </div>
        <div class="detail-item">
            <span class="detail-label">节点类型:</span>
            <span class="detail-value">${nodeData.type === 'user' ? '用户' : 'IP地址'}</span>
        </div>
        <div class="detail-item">
            <span class="detail-label">风险等级:</span>
            <span class="detail-value ${riskClass}">${riskText}</span>
        </div>
        <div class="detail-item">
            <span class="detail-label">关联操作:</span>
            <span class="detail-value">${relatedLinks.length} 条</span>
        </div>
    `;

    if (relatedLinks.length > 0) {
        html += '<div class="detail-item"><span class="detail-label">操作记录:</span></div>';
        relatedLinks.slice(0, 5).forEach(link => {
            const otherNode = link.source === nodeData.id ? link.target : link.source;
            const direction = link.source === nodeData.id ? '→' : '←';
            const displayName = otherNode.replace(/^user_/, '').replace(/^ip_/, '');
            html += `
                <div class="detail-item">
                    <span class="detail-value" style="font-size:11px;">${displayName} ${direction} ${link.action} (${link.time})</span>
                </div>
            `;
        });
    }

    detailContent.innerHTML = html;
    detailPanel.style.display = 'block';
}

function processNodeStyle(node) {
    let colorKey = node.type;
    let size = 50;
    let isHighlighted = highlightedNodes.has(node.id);
    let isFocus = currentFocusNode === node.id;

    if (node.risk === 'extreme') {
        colorKey = 'extreme';
        size = 70;
    }

    if (isFocus) {
        size = 80;
    }

    let itemStyle = {
        color: isHighlighted ? highlightColor.normal : nodeColorMap[colorKey].normal,
        borderColor: isFocus ? '#ffffff' : (isHighlighted ? highlightColor.emphasis : nodeColorMap[colorKey].emphasis),
        borderWidth: isFocus ? 5 : (isHighlighted ? 3 : (node.risk === 'extreme' ? 4 : 2)),
        shadowBlur: isFocus ? 40 : (isHighlighted ? 30 : (node.risk === 'extreme' ? 20 : 10)),
        shadowColor: isFocus ? '#ffffff' : (isHighlighted ? highlightColor.normal : nodeColorMap[colorKey].normal)
    };

    return {
        ...node,
        symbolSize: size,
        itemStyle: itemStyle,
        label: {
            show: true,
            formatter: node.name,
            fontSize: isFocus ? 14 : 11,
            fontWeight: isFocus ? 'bold' : 'normal',
            color: '#e2e8f0'
        },
        emphasis: {
            itemStyle: {
                color: isHighlighted ? highlightColor.emphasis : nodeColorMap[colorKey].emphasis,
                shadowBlur: isFocus ? 50 : 30,
                shadowColor: isHighlighted ? highlightColor.emphasis : nodeColorMap[colorKey].emphasis
            },
            label: {
                fontSize: isFocus ? 16 : 13,
                fontWeight: 'bold'
            }
        }
    };
}

function processLinkStyle(link) {
    const isRelated = currentFocusNode && (link.source === currentFocusNode || link.target === currentFocusNode);
    
    return {
        ...link,
        lineStyle: {
            color: isRelated ? 'rgba(251, 191, 36, 0.8)' : 'rgba(100, 116, 139, 0.4)',
            width: isRelated ? 3 : 1.5,
            curveness: 0.1
        },
        label: {
            show: true,
            formatter: link.action,
            fontSize: 10,
            color: isRelated ? '#fbbf24' : '#94a3b8'
        },
        emphasis: {
            lineStyle: {
                color: isRelated ? 'rgba(251, 191, 36, 1)' : 'rgba(59, 130, 246, 0.8)',
                width: isRelated ? 5 : 3
            }
        }
    };
}

function filterData() {
    const showUsers = document.getElementById('showUsers').checked;
    const showIPs = document.getElementById('showIPs').checked;
    const showRiskOnly = document.getElementById('showRiskOnly').checked;

    if (!rawData) return;

    let filteredNodes = [...rawData.nodes];
    let filteredLinks = [...rawData.links];

    if (showRiskOnly) {
        const riskyNodeIds = new Set(
            rawData.nodes
                .filter(n => n.risk === 'extreme')
                .map(n => n.id)
        );
        
        const relatedNodeIds = new Set(riskyNodeIds);
        filteredLinks = filteredLinks.filter(link => {
            const hasRisk = riskyNodeIds.has(link.source) || riskyNodeIds.has(link.target);
            if (hasRisk) {
                relatedNodeIds.add(link.source);
                relatedNodeIds.add(link.target);
            }
            return hasRisk;
        });
        filteredNodes = filteredNodes.filter(n => relatedNodeIds.has(n.id));
    } else {
        if (!showUsers) {
            filteredNodes = filteredNodes.filter(n => n.type !== 'user');
        }
        if (!showIPs) {
            filteredNodes = filteredNodes.filter(n => n.type !== 'ip');
        }
        
        const visibleNodeIds = new Set(filteredNodes.map(n => n.id));
        filteredLinks = filteredLinks.filter(
            link => visibleNodeIds.has(link.source) && visibleNodeIds.has(link.target)
        );
    }

    currentNodes = filteredNodes;
    currentLinks = filteredLinks;

    renderChart();
}

function renderChart() {
    const nodes = currentNodes.map(processNodeStyle);
    const links = currentLinks.map(processLinkStyle);

    const option = {
        backgroundColor: 'transparent',
        tooltip: {
            trigger: 'item',
            backgroundColor: 'rgba(15, 23, 42, 0.95)',
            borderColor: 'rgba(59, 130, 246, 0.5)',
            textStyle: {
                color: '#e2e8f0',
                fontSize: 12
            },
            formatter: function(params) {
                if (params.dataType === 'node') {
                    const riskText = params.data.risk === 'extreme' ? '<span style="color:#ef4444;">极度危险</span>' : '<span style="color:#10b981;">正常</span>';
                    return `
                        <div style="padding:4px;">
                            <strong>${params.data.name}</strong><br/>
                            类型: ${params.data.type === 'user' ? '用户' : 'IP'}<br/>
                            风险: ${riskText}
                        </div>
                    `;
                } else if (params.dataType === 'edge') {
                    const sourceName = params.data.source.replace(/^user_/, '').replace(/^ip_/, '');
                    const targetName = params.data.target.replace(/^user_/, '').replace(/^ip_/, '');
                    return `
                        <div style="padding:4px;">
                            ${sourceName} → ${targetName}<br/>
                            操作: ${params.data.action}<br/>
                            时间: ${params.data.time}
                        </div>
                    `;
                }
                return '';
            }
        },
        animationDuration: 1500,
        animationEasingUpdate: 'quinticInOut',
        series: [{
            type: 'graph',
            layout: 'force',
            data: nodes,
            links: links,
            roam: true,
            draggable: true,
            focusNodeAdjacency: true,
            force: {
                repulsion: 800,
                edgeLength: 180,
                gravity: 0.1,
                friction: 0.6
            },
            emphasis: {
                focus: 'adjacency',
                lineStyle: {
                    width: 4
                }
            },
            lineStyle: {
                curveness: 0.1
            },
            edgeLabel: {
                fontSize: 10,
                color: '#94a3b8'
            }
        }]
    };

    chart.setOption(option, true);
}

function updateRankings(data) {
    const rankingList = document.getElementById('rankingList');
    const evilRankings = data.evil_rankings || [];

    if (evilRankings.length === 0) {
        rankingList.innerHTML = '<div class="ranking-empty">暂无数据</div>';
        return;
    }

    let html = '';
    evilRankings.forEach((item, index) => {
        const rank = index + 1;
        const rankClass = `rank-${rank}`;
        const reasons = item.reasons || [];
        const reasonText = reasons.length > 0 ? reasons.join('、') : '暂无详细记录';

        html += `
            <div class="ranking-item" data-user="${item.user}" data-node-id="user_${item.user}">
                <div class="ranking-badge ${rankClass}">${rank}</div>
                <div class="ranking-info">
                    <div class="ranking-name">${item.user}</div>
                    <div class="ranking-score">深夜登录 ${item.night_logins} 次 · 敏感文件 ${item.sensitive_accesses} 次</div>
                    <div class="ranking-reason" title="${reasonText}">${reasonText}</div>
                </div>
                <div class="ranking-score-value">${item.score}</div>
            </div>
        `;
    });

    rankingList.innerHTML = html;

    rankingList.querySelectorAll('.ranking-item').forEach(item => {
        item.addEventListener('click', () => {
            const userId = item.dataset.user;
            const nodeId = item.dataset.nodeId;
            focusOnRankingUser(nodeId, userId);
        });
    });
}

function focusOnRankingUser(nodeId, userName) {
    clearHighlight();

    const rankingItems = document.querySelectorAll('.ranking-item');
    rankingItems.forEach(item => {
        item.classList.remove('active');
        if (item.dataset.user === userName) {
            item.classList.add('active');
        }
    });

    currentFocusNode = nodeId;

    const adjacentNodeIds = new Set();
    adjacentNodeIds.add(nodeId);

    currentLinks.forEach(link => {
        if (link.source === nodeId) {
            adjacentNodeIds.add(link.target);
        } else if (link.target === nodeId) {
            adjacentNodeIds.add(link.source);
        }
    });

    highlightedNodes = adjacentNodeIds;

    renderChart();

    startBlinkEffect();

    focusChartOnNode(nodeId);
}

function focusChartOnNode(nodeId) {
    const nodes = currentNodes.map(processNodeStyle);
    const links = currentLinks.map(processLinkStyle);

    const option = {
        series: [{
            data: nodes,
            links: links
        }]
    };

    chart.setOption(option);
}

function startBlinkEffect() {
    if (blinkTimer) {
        clearInterval(blinkTimer);
    }

    let isVisible = true;
    blinkTimer = setInterval(() => {
        if (isVisible) {
            highlightedNodes.forEach(nodeId => {
                const nodeIndex = currentNodes.findIndex(n => n.id === nodeId);
                if (nodeIndex >= 0) {
                    chart.dispatchAction({
                        type: 'hideTip',
                        seriesIndex: 0,
                        dataIndex: nodeIndex
                    });
                }
            });
        } else {
            highlightedNodes.forEach(nodeId => {
                const nodeIndex = currentNodes.findIndex(n => n.id === nodeId);
                if (nodeIndex >= 0) {
                    chart.dispatchAction({
                        type: 'highlight',
                        seriesIndex: 0,
                        dataIndex: nodeIndex
                    });
                }
            });
        }
        isVisible = !isVisible;
    }, 500);

    setTimeout(() => {
        clearInterval(blinkTimer);
        blinkTimer = null;
        renderChart();
    }, 3000);
}

function clearHighlight() {
    if (blinkTimer) {
        clearInterval(blinkTimer);
        blinkTimer = null;
    }

    highlightedNodes.clear();
    currentFocusNode = null;

    const rankingItems = document.querySelectorAll('.ranking-item');
    rankingItems.forEach(item => {
        item.classList.remove('active');
    });

    renderChart();
}

async function loadData() {
    const loading = document.getElementById('loading');
    const errorMsg = document.getElementById('errorMsg');
    const errorText = document.getElementById('errorText');

    loading.style.display = 'block';
    errorMsg.style.display = 'none';

    try {
        const response = await fetch(`${API_BASE}/topology`);
        const data = await response.json();

        if (data.error) {
            throw new Error(data.error);
        }

        if (data.message) {
            loading.style.display = 'none';
            errorText.textContent = data.message;
            errorMsg.style.display = 'block';
            return;
        }

        rawData = data;
        currentNodes = [...data.nodes];
        currentLinks = [...data.links];

        updateStats(data);
        updateAlerts(data);
        updateRankings(data);
        filterData();

        loading.style.display = 'none';
    } catch (error) {
        loading.style.display = 'none';
        errorText.textContent = `加载失败: ${error.message}`;
        errorMsg.style.display = 'block';
        console.error('Load data error:', error);
    }
}

function updateStats(data) {
    document.getElementById('totalNodes').textContent = data.stats?.total_nodes || data.nodes.length;
    document.getElementById('totalLinks').textContent = data.stats?.total_links || data.links.length;
    document.getElementById('riskyNodes').textContent = data.stats?.risky_nodes || 0;
    document.getElementById('updateTime').textContent = new Date().toLocaleString('zh-CN');
}

function updateAlerts(data) {
    const alertPanel = document.getElementById('alertPanel');
    const alertContent = document.getElementById('alertContent');

    const riskyIPs = data.stats?.risky_ips || [];

    if (riskyIPs.length > 0) {
        let html = '';
        riskyIPs.forEach(ip => {
            html += `
                <div class="alert-item">
                    <strong>⚠️ 检测到极度危险IP</strong><br/>
                    IP: ${ip}<br/>
                    原因: 凌晨3点被超过10个不同账号登录
                </div>
            `;
        });
        alertContent.innerHTML = html;
        alertPanel.style.display = 'block';
    } else {
        alertPanel.style.display = 'none';
    }
}

function setupEventListeners() {
    document.getElementById('refreshBtn').addEventListener('click', () => {
        clearHighlight();
        loadData();
    });
    document.getElementById('resetLayoutBtn').addEventListener('click', () => {
        clearHighlight();
        if (chart) {
            chart.dispatchAction({
                type: 'restore'
            });
        }
    });

    document.getElementById('showUsers').addEventListener('change', filterData);
    document.getElementById('showIPs').addEventListener('change', filterData);
    document.getElementById('showRiskOnly').addEventListener('change', filterData);
}

document.addEventListener('DOMContentLoaded', () => {
    initChart();
    setupEventListeners();
    loadData();
});
