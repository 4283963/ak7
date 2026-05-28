# 企业内网安全审计系统 - 技术架构文档

## 1. 总体架构设计

### 1.1 系统架构图

```mermaid
graph TD
    A[日志文件目录] --> B[日志解析模块]
    B --> C[结构化数据存储]
    C --> D[NetworkX 拓扑构建]
    D --> E[风险检测引擎]
    E --> F[Flask API 服务]
    F --> G[前端 Echarts 可视化]
    
    style A fill:#f9f,stroke:#333,stroke-width:2px
    style G fill:#9f9,stroke:#333,stroke-width:2px
```

### 1.2 目录结构

```
ak7/
├── backend/                    # Python 后端
│   ├── app.py                  # Flask 主应用
│   ├── requirements.txt        # 依赖包列表
│   ├── modules/
│   │   ├── log_parser.py       # 日志解析模块
│   │   ├── topology_builder.py # 拓扑构建模块
│   │   └── risk_detector.py    # 风险检测模块
│   └── logs/                   # 日志文件目录
│       ├── server1.log
│       ├── server2.log
│       └── ...
├── frontend/                   # 前端页面
│   ├── index.html
│   ├── css/
│   │   └── style.css
│   └── js/
│       └── app.js
└── .trae/
    └── documents/
        ├── PRD.md
        └── ARCHITECTURE.md
```

---

## 2. 后端技术设计

### 2.1 技术栈

| 组件 | 技术选型 | 版本 | 用途 |
|------|---------|------|------|
| Web框架 | Flask | 3.0+ | API 服务 |
| 数据处理 | Pandas | 2.0+ | 数据清洗与分析 |
| 图计算 | NetworkX | 3.0+ | 拓扑网络构建 |
| 日志解析 | 正则表达式 | - | 字段提取 |
| JSON序列化 | json | 标准库 | API响应 |

### 2.2 日志解析模块 (log_parser.py)

#### 日志格式假设
```
[2026-05-27 03:05:22] user=zhangshan action=login ip=192.168.1.100 status=success
[2026-05-27 03:06:15] user=lisi action=login ip=192.168.1.100 status=success
[2026-05-27 10:30:00] user=wangwu action=file_access ip=192.168.1.200 file=/etc/passwd
```

#### 正则表达式设计
```python
PATTERN = r'\[(?P<time>[\d\- :]+)\]\s+user=(?P<user>\S+)\s+action=(?P<action>\S+)\s+ip=(?P<ip>\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})'
```

#### 核心功能
- 遍历 logs/ 目录下所有 .log 文件
- 逐行匹配正则提取字段
- 返回 DataFrame 格式的结构化数据

### 2.3 拓扑构建模块 (topology_builder.py)

#### 图结构设计
- **节点 (Nodes)**:
  - 用户节点: `id=user:{username}`, `type=user`
  - IP节点: `id=ip:{ip_address}`, `type=ip`
  
- **边 (Edges)**:
  - 用户 → IP: 表示操作关系
  - 属性: `action`（操作行为）, `time`（操作时间）

#### 输出格式转换
NetworkX Graph → Echarts 兼容格式:
```python
def graph_to_echarts(G):
    nodes = [{"id": n, **G.nodes[n]} for n in G.nodes()]
    links = [{"source": u, "target": v, **G.edges[u,v]} for u,v in G.edges()]
    return {"nodes": nodes, "links": links}
```

### 2.4 风险检测模块 (risk_detector.py)

#### 检测逻辑
```python
def detect_extreme_risk(df):
    # 筛选凌晨3点的登录记录
    mask = (df['time'].dt.hour == 3) & (df['action'] == 'login')
    midnight_logins = df[mask]
    
    # 按IP分组，统计不同用户数
    ip_user_counts = midnight_logins.groupby('ip')['user'].nunique()
    
    # 返回超过10个用户的IP列表
    risky_ips = ip_user_counts[ip_user_counts > 10].index.tolist()
    return risky_ips
```

#### 风险等级
- `normal`: 正常节点
- `extreme`: 极度危险（半夜3点被10+账号登录）

### 2.5 Flask API 设计

```python
@app.route('/api/v1/audit/topology', methods=['GET'])
def get_topology():
    # 1. 解析日志
    df = log_parser.parse_logs('./logs/')
    
    # 2. 构建拓扑
    G = topology_builder.build_graph(df)
    
    # 3. 风险检测
    risky_ips = risk_detector.detect_extreme_risk(df)
    
    # 4. 标记风险节点
    for ip in risky_ips:
        node_id = f"ip:{ip}"
        if node_id in G.nodes:
            G.nodes[node_id]['risk'] = 'extreme'
    
    # 5. 转换格式并返回
    return jsonify(graph_to_echarts(G))
```

---

## 3. 前端技术设计

### 3.1 技术栈

| 组件 | 技术选型 | 版本 | 用途 |
|------|---------|------|------|
| 图表库 | Echarts | 5.4+ | 拓扑图渲染 |
| 交互 | Vanilla JS | ES6+ | 业务逻辑 |
| 样式 | CSS3 | - | 界面美化 |
| 数据请求 | Fetch API | - | API调用 |

### 3.2 Echarts Graph 配置

#### 节点样式映射
```javascript
const nodeColorMap = {
  user: { normal: '#3b82f6', emphasis: '#60a5fa' },
  ip: { normal: '#10b981', emphasis: '#34d399' },
  extreme: { normal: '#ef4444', emphasis: '#f87171' }
};
```

#### 力导向布局配置
```javascript
option = {
  series: [{
    type: 'graph',
    layout: 'force',
    force: {
      repulsion: 800,
      edgeLength: 150,
      gravity: 0.1
    },
    roam: true,
    draggable: true,
    emphasis: {
      focus: 'adjacency'
    }
  }]
};
```

### 3.3 核心交互

1. **页面加载**: 调用 `/api/v1/audit/topology` 获取数据
2. **节点点击**: 显示节点详情面板（ID、类型、风险等级、关联操作）
3. **图例筛选**: 支持按节点类型筛选显示
4. **危险节点高亮**: 极度危险节点使用特殊样式（红色 + 脉动动画）

---

## 4. 数据流程

```mermaid
sequenceDiagram
    participant FE as 前端
    participant API as Flask API
    participant PARSER as 日志解析
    participant BUILDER as 拓扑构建
    participant DETECTOR as 风险检测
    
    FE->>API: GET /api/v1/audit/topology
    API->>PARSER: 解析 logs/*.log
    PARSER-->>API: 返回结构化 DataFrame
    API->>BUILDER: 构建 NetworkX 图
    BUILDER-->>API: 返回 Graph 对象
    API->>DETECTOR: 执行风险检测
    DETECTOR-->>API: 返回危险IP列表
    API->>API: 标记风险节点
    API-->>FE: 返回 Echarts 格式 JSON
    FE->>FE: 渲染拓扑图
```

---

## 5. 部署与运行

### 5.1 后端启动

```bash
cd backend
pip install -r requirements.txt
python app.py
```

服务地址: `http://localhost:5000`

### 5.2 前端启动

```bash
cd frontend
python -m http.server 8080
```

访问地址: `http://localhost:8080`

---

## 6. 扩展规划

| 阶段 | 功能点 | 说明 |
|------|--------|------|
| V1.0 | 基础拓扑可视化 | 完成当前需求 |
| V1.1 | 时间范围筛选 | 支持按时间段查看拓扑 |
| V1.2 | 多维度风险检测 | 增加更多风险检测规则 |
| V1.3 | 数据导出 | 支持导出拓扑数据为 JSON/PNG |
| V2.0 | 实时日志监听 | 增量解析新增日志 |
