"""Run interleaved cold HTTPS GETs to configured website endpoints. Python 3.10+."""
import argparse
import datetime as dt
import gzip
import hashlib
import http.client
import ipaddress
import json
import os
from pathlib import Path
import random
import re
import socket
import ssl
import threading
import time
import zlib
import io


def context_for(route):
    if route.get('pin'):
        if route['kind'] != 'origin' or not re.fullmatch('[a-f0-9]{64}', route['pin']):
            raise ValueError('Only an origin can use an explicit SHA-256 leaf fingerprint')
        return ssl._create_unverified_context()
    return ssl.create_default_context(cafile=route.get('cafile'))


def measure(cfg, route, target, context):
    host = cfg['host']
    path = target['path']
    record = dict(time=dt.datetime.now().astimezone().isoformat(timespec='seconds'),
                  route=route['id'], kind=route['kind'], test=target['id'], ok=False)
    if route['kind'] in ('default', 'candidate') and ipaddress.ip_address(route['ip']).is_global:
        record['address'] = route['ip']
    for key in ('province', 'isp', 'probe'):
        if cfg.get(key):
            record[key] = cfg[key]
    started = time.monotonic()
    limit = target.get('timeout', 9)
    def elapsed():
        return round((time.monotonic() - started) * 1000)

    stage = 'TCP'
    link = socket.socket(socket.AF_INET)
    def expire():
        try:
            link.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass
    watchdog = threading.Timer(limit, expire)
    watchdog.start()
    try:
        link.settimeout(limit)
        proxy = route['kind'] == 'proxy'
        if not proxy:
            if cfg.get('windows_index'):
                if os.name != 'nt':
                    raise ValueError('windows_index requires Windows')
                link.setsockopt(socket.IPPROTO_IP, 31, socket.htonl(cfg['windows_index']))
            if cfg.get('bind'):
                link.bind((cfg['bind'], 0))
        link.connect((route['ip'], route.get('port', 443)))
        if proxy:
            stage = 'CONNECT'
            link.sendall(f'CONNECT {host}:443 HTTP/1.1\r\nHost: {host}:443\r\n\r\n'.encode())
            connect = http.client.HTTPResponse(link)
            connect.begin()
            if connect.status != 200:
                raise ValueError('Proxy rejected CONNECT')
            connect.close()
        record['tcp'] = elapsed()
        stage = 'TLS'
        link = context.wrap_socket(link, server_hostname=host, do_handshake_on_connect=False)
        link.do_handshake()
        if route.get('pin') and hashlib.sha256(link.getpeercert(True)).hexdigest() != route['pin']:
            raise ssl.SSLError('Certificate pin changed')
        record['tls'] = elapsed() - record['tcp']
        stage = 'HEADERS'
        link.sendall(f'GET {path} HTTP/1.1\r\nHost: {host}\r\nAccept-Encoding: gzip\r\nConnection: close\r\nUser-Agent: EdgeRouteLab/1\r\n\r\n'.encode('ascii'))
        with http.client.HTTPResponse(link) as response:
            response.begin()
            record.update(first=elapsed(), status=response.status,
                          pop=response.getheader('CF-Ray', '').split('-')[-1][:6],
                          cache=response.getheader('CF-Cache-Status', '')[:20],
                          encoding=response.getheader('Content-Encoding', 'identity'))
            stage = 'BODY'
            data = response.read(8_388_609)
            record.update(size=len(data), total=elapsed())
            if len(data)>8_388_608 or response.length or record['total'] >= limit * 1000:
                raise ValueError('Incomplete, oversized or late response')
            stage = 'CHECK'
            if response.status != target.get('status', 200):
                raise ValueError('HTTP')
            if record['encoding'] == 'gzip':
                with gzip.GzipFile(fileobj=io.BytesIO(data)) as decoded:
                    data = decoded.read(33554433)
                if len(data) > 33554432:
                    raise ValueError('Decoded resource too large')
            if target.get('contains', '').encode() not in data:
                raise ValueError('Unexpected body')
            if target.get('sha256') and hashlib.sha256(data).hexdigest() != target['sha256']:
                raise ValueError('Asset changed')
            if path == '/cdn-cgi/trace':
                country = re.search(rb'(?m)^loc=([A-Z]{2})', data)
                record['country'] = country[1].decode() if country else ''
            record['ok'] = True
    except (OSError, http.client.HTTPException, ValueError, EOFError, zlib.error) as exc:
        record['error'] = stage + '/' + ('timeout' if elapsed() >= limit * 1000 - 30 else type(exc).__name__)
    finally:
        watchdog.cancel()
        link.close()
    record.setdefault('total', elapsed())
    return record


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('config', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    cfg = json.loads(args.config.read_text(encoding='utf-8-sig'))
    if not re.fullmatch('[a-zA-Z0-9.-]+', cfg['host']):
        raise ValueError('Expected an ASCII DNS name')
    routes = cfg['routes']
    contexts = {r['id']: context_for(r) for r in routes}
    if len(contexts) != len(routes):
        raise ValueError('Duplicate route id')
    for route in routes:
        address = ipaddress.IPv4Address(route['ip'])
        if route['kind'] == 'proxy' and not address.is_loopback:
            raise ValueError('Proxy must be local')
    for target in cfg['tests']:
        if not re.fullmatch(r'/[^\s?#]*', target['path']):
            raise ValueError('Use a public path without credentials or query strings')
    test_ids = {target['id'] for target in cfg['tests']}
    for phase in cfg['phases']:
        if set(phase['routes']) - contexts.keys() or set(phase['tests']) - test_ids:
            raise ValueError('Unknown route or test id in phase')
    with args.output.open('x',encoding='utf-8') as f:
        for phase in cfg['phases']:
            for index in range(phase['rounds']):
                for target in cfg['tests']:
                    if target['id'] not in phase['tests']:
                        continue
                    selected = [r for r in routes if r['id'] in phase['routes']]
                    random.shuffle(selected)
                    for route in selected:
                        result = measure(cfg,route,target,contexts[route['id']])
                        result.update(phase=phase['name'], round=index+1, host=cfg['host'], deadline=target.get('timeout',9))
                        print(json.dumps(result,ensure_ascii=False),file=f,flush=True)
                        print(result['route'],result['test'],result.get('error','ok'),result['total'],flush=True)
                        time.sleep(cfg.get('interval',0.3))

if __name__ == '__main__':
    main()
