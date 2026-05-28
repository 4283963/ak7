import networkx as nx
import pandas as pd


def build_graph(df):
    G = nx.DiGraph()

    if df.empty:
        return G

    df = df.reset_index(drop=True)
    
    for _, row in df.iterrows():
        user_id = str(row['user']).strip()
        ip_id = str(row['ip']).strip()
        
        user_node_id = f"user_{user_id}"
        ip_node_id = f"ip_{ip_id}"

        if user_node_id not in G.nodes:
            G.add_node(
                user_node_id,
                id=user_node_id,
                name=str(user_id),
                type='user',
                risk='normal'
            )

        if ip_node_id not in G.nodes:
            G.add_node(
                ip_node_id,
                id=ip_node_id,
                name=str(ip_id),
                type='ip',
                risk='normal'
            )

        edge_key = (user_node_id, ip_node_id)
        if edge_key not in G.edges:
            time_str = row['time'].strftime('%Y-%m-%d %H:%M:%S') if pd.notna(row['time']) else ''
            G.add_edge(
                user_node_id,
                ip_node_id,
                action=str(row['action']).strip(),
                time=time_str
            )

    return G


def graph_to_echarts(G):
    nodes = []
    for node_id in G.nodes:
        node_data = G.nodes[node_id].copy()
        node_data['id'] = str(node_data.get('id', node_id))
        node_data['name'] = str(node_data.get('name', node_id))
        nodes.append(node_data)

    links = []
    for u, v in G.edges:
        edge_data = G.edges[u, v].copy()
        links.append({
            'source': str(u),
            'target': str(v),
            **edge_data
        })

    return {'nodes': nodes, 'links': links}
