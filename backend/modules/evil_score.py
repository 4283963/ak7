import pandas as pd

SENSITIVE_PATHS = [
    '/etc/shadow', '/etc/passwd', '/etc/sudoers', '/etc/ssh/',
    '/var/log/auth.log', '/root/', '/home/*/.ssh/',
    '/proc/', '/sys/', '/boot/', '/etc/hosts',
    '/etc/iptables/', '/etc/network/', '/var/log/secure'
]

NIGHT_HOUR_START = 0
NIGHT_HOUR_END = 5


def is_sensitive_file(file_path):
    if not file_path:
        return False
    file_path = str(file_path).lower()
    for sensitive in SENSITIVE_PATHS:
        if sensitive.endswith('*'):
            prefix = sensitive.rstrip('*')
            if file_path.startswith(prefix):
                return True
        elif sensitive in file_path:
            return True
    return False


def calculate_evil_score(df):
    if df.empty:
        return []

    night_logins = df[
        (df['time'].dt.hour >= NIGHT_HOUR_START) &
        (df['time'].dt.hour <= NIGHT_HOUR_END) &
        (df['action'].str.lower().isin(['login', 'logon', 'connect']))
    ]

    night_login_counts = night_logins.groupby('user').size().to_dict()

    file_access = df[df['action'].str.lower().isin(['file_access', 'read_file', 'open', 'view'])]
    
    sensitive_access_counts = {}
    for _, row in file_access.iterrows():
        user = row['user']
        file_path = row.get('file', '')
        if is_sensitive_file(file_path):
            sensitive_access_counts[user] = sensitive_access_counts.get(user, 0) + 1

    all_users = set(df['user'].unique())
    user_scores = []

    for user in all_users:
        night_login_count = night_login_counts.get(user, 0)
        sensitive_access_count = sensitive_access_counts.get(user, 0)
        
        score = (night_login_count * 10) + (sensitive_access_count * 15)
        
        reasons = []
        if night_login_count > 0:
            reasons.append(f"深夜登录{night_login_count}次")
        if sensitive_access_count > 0:
            reasons.append(f"访问敏感文件{sensitive_access_count}次")

        user_scores.append({
            'user': user,
            'score': score,
            'night_logins': night_login_count,
            'sensitive_accesses': sensitive_access_count,
            'reasons': reasons
        })

    user_scores.sort(key=lambda x: x['score'], reverse=True)
    
    return user_scores[:5]
