import os
import re
import pandas as pd

WHITESPACE_NORMALIZE_PATTERN = re.compile(r'[\t\u3000\u00A0\u2000-\u200B]+')

LOG_PATTERNS = [
    re.compile(
        r'\[(?P<time>[\d\- :]+)\][\s\S]*?'
        r'user=(?P<user>\S+)[\s\S]*?'
        r'action=(?P<action>\S+)[\s\S]*?'
        r'ip=(?P<ip>\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})'
        r'(?:[\s\S]*?file=(?P<file>\S+))?'
    ),
    re.compile(
        r'(?P<time>\d{4}-\d{2}-\d{2}[\sT]\d{2}:\d{2}:\d{2})[\s\S]*?'
        r'user[=:]\s*(?P<user>\S+)[\s\S]*?'
        r'action[=:]\s*(?P<action>\S+)[\s\S]*?'
        r'ip[=:]\s*(?P<ip>\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})'
        r'(?:[\s\S]*?file[=:]\s*(?P<file>\S+))?'
    ),
    re.compile(
        r'(?P<time>\d{4}-\d{2}-\d{2}[\sT]\d{2}:\d{2}:\d{2})[\s\S]*?'
        r'(?:username|operator)[=:]\s*(?P<user>\S+)[\s\S]*?'
        r'(?:event|operation)[=:]\s*(?P<action>\S+)[\s\S]*?'
        r'(?:dst_ip|target_ip|server_ip)[=:]\s*(?P<ip>\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})'
        r'(?:[\s\S]*?file[=:]\s*(?P<file>\S+))?'
    )
]


def normalize_whitespace(text):
    return WHITESPACE_NORMALIZE_PATTERN.sub(' ', text)


def parse_log_file(file_path):
    records = []
    try:
        with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                
                line = normalize_whitespace(line)
                
                matched = False
                for pattern in LOG_PATTERNS:
                    match = pattern.search(line)
                    if match:
                        record = match.groupdict()
                        for key in record:
                            if isinstance(record[key], str):
                                record[key] = record[key].strip()
                        records.append(record)
                        matched = True
                        break
                
                if not matched:
                    pass
                    
    except Exception as e:
        print(f"Error parsing {file_path}: {e}")
    return records


def parse_logs(log_dir):
    all_records = []
    if not os.path.exists(log_dir):
        print(f"Log directory {log_dir} does not exist")
        return pd.DataFrame()

    for filename in os.listdir(log_dir):
        if filename.endswith('.log'):
            file_path = os.path.join(log_dir, filename)
            records = parse_log_file(file_path)
            all_records.extend(records)

    df = pd.DataFrame(all_records)
    if not df.empty:
        try:
            df['time'] = pd.to_datetime(df['time'], errors='coerce')
        except Exception as e:
            print(f"Error parsing time: {e}")
            df['time'] = pd.NaT
    
    return df
