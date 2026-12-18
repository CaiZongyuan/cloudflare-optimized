"""Build a self-contained HTML report from probe JSON Lines files."""
import argparse
import json
from pathlib import Path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('files', nargs='+', type=Path)
    parser.add_argument('--notes', type=Path)
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    rows = [json.loads(line) for file in args.files
            for line in file.read_text(encoding='utf-8-sig').splitlines() if line.strip()]
    if not rows or len({row['host'] for row in rows}) != 1:
        parser.error('Expected measurements from one host')
    notes = json.loads(args.notes.read_text(encoding='utf-8-sig')) if args.notes else {}
    template = Path(__file__).resolve().parents[1] / 'assets' / 'report.html'
    data = json.dumps({'rows':rows, 'notes':notes}, ensure_ascii=False).replace('<', chr(92)+'u003c')
    html = template.read_text(encoding='utf-8').replace('REPORT_DATA',data)
    args.out.parent.mkdir(exist_ok=True, parents=True)
    args.out.write_text(html,encoding='utf-8')
    print(len(rows),'observations written to',args.out)


if __name__=='__main__':
    main()
