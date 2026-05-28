import os
from flask import Flask, jsonify
from flask_cors import CORS

from modules.log_parser import parse_logs
from modules.topology_builder import build_graph, graph_to_echarts
from modules.risk_detector import detect_extreme_risk
from modules.evil_score import calculate_evil_score

app = Flask(__name__)
CORS(app)

LOG_DIR = os.path.join(os.path.dirname(__file__), 'logs')


@app.route('/api/v1/audit/topology', methods=['GET'])
def get_topology():
    try:
        df = parse_logs(LOG_DIR)
        if df.empty:
            return jsonify({'nodes': [], 'links': [], 'message': 'No log data found'})

        G = build_graph(df)
        risky_ips = detect_extreme_risk(df)

        for ip in risky_ips:
            node_id = f"ip_{ip}"
            if node_id in G.nodes:
                G.nodes[node_id]['risk'] = 'extreme'

        result = graph_to_echarts(G)
        result['stats'] = {
            'total_nodes': len(G.nodes),
            'total_links': len(G.edges),
            'risky_nodes': len(risky_ips),
            'risky_ips': risky_ips
        }

        evil_rankings = calculate_evil_score(df)
        result['evil_rankings'] = evil_rankings

        return jsonify(result)
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/v1/audit/health', methods=['GET'])
def health():
    return jsonify({'status': 'ok', 'log_dir': LOG_DIR})


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5001, debug=True)
