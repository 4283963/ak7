def detect_extreme_risk(df):
    if df.empty:
        return []

    mask = (df['time'].dt.hour == 3) & (df['action'] == 'login')
    midnight_logins = df[mask]

    if midnight_logins.empty:
        return []

    ip_user_counts = midnight_logins.groupby('ip')['user'].nunique()
    risky_ips = ip_user_counts[ip_user_counts > 10].index.tolist()

    return risky_ips
