"""불사자 엑셀 10개 → 분류사전.sqlite(전체) + 분류.csv(검증 대상) + 시험.csv(100개).

사용: python tools/build-dictionary.py <엑셀 폴더> <출력 폴더>   (openpyxl 필요)
불사자 자료는 재배포 금지라 출력 폴더는 이 저장소 밖에 둔다. 엑셀 원본은 읽기만 한다.
"""
import csv, glob, os, random, sqlite3, sys
from multiprocessing import Pool
from urllib.parse import quote

MIN_VERIFY = 1000
TYPES = {"쇼핑성": "쇼핑형", "정보성": "검색형"}
HEAD = ["키워드", "대분류", "카테고리", "브랜드", "불사자라벨", "유형", "근거", "점수", "카테고리상태", "검색량", "갱신일"]


def norm(s):
    return "".join(str(s).split()).lower()


def read(path):
    import openpyxl
    rows = openpyxl.load_workbook(path, read_only=True).worksheets[0].iter_rows(values_only=True, max_col=11)
    head = next(rows)
    assert head[0] == "키워드" and head[1] == "카테고리" and head[3] == "쇼핑성", (path, head)
    return [(str(r[0]), str(r[1] or "").strip(">"), r[2] or "", r[3] or "", int(r[6] or 0), int(r[7] or 0)) for r in rows if r[0] is not None]


def main(src, out):
    files = sorted(glob.glob(os.path.join(src, "*.xlsx")))
    assert files, "엑셀이 없습니다: " + src
    db_path = os.path.join(out, "분류사전.sqlite")
    assert not os.path.exists(db_path), "이미 있습니다. 덮어쓰지 않습니다: " + db_path
    os.makedirs(out, exist_ok=True)

    best, paths, total = {}, {}, 0
    with Pool(4) as pool:
        for rows in pool.imap(read, files):
            for r in rows:
                total += 1
                k = norm(r[0])
                paths.setdefault(k, set()).add(r[1])
                if k not in best or r[5] > best[k][5]:  # 같은 키워드는 검색량이 큰 줄을 쓴다
                    best[k] = r

    con = sqlite3.connect(db_path)
    con.execute("""CREATE TABLE keywords(정규화 TEXT PRIMARY KEY, 키워드 TEXT, 대분류 TEXT, 카테고리 TEXT, 다른카테고리 TEXT,
        브랜드 TEXT, 불사자라벨 TEXT, 유형 TEXT, 근거 TEXT, 점수 REAL, 카테고리상태 TEXT, 불사자작년검색량 INT, 불사자30일검색량 INT, 갱신일 TEXT)""")
    con.executemany("INSERT INTO keywords VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (
        (k, r[0], r[1].split(">")[0], r[1], " | ".join(sorted(paths[k] - {r[1]})), r[2], r[3],
         TYPES.get(r[3], "미확인"), "불사자" if r[3] in TYPES else "", None, "미검증", r[4], r[5], None) for k, r in best.items()))
    con.execute("CREATE INDEX i_cat ON keywords(카테고리, 유형)")
    con.commit()

    cols = "키워드,대분류,카테고리,브랜드,불사자라벨,유형,근거,'',카테고리상태,불사자30일검색량,''"
    queue = con.execute(f"SELECT {cols} FROM keywords WHERE 불사자30일검색량>=? ORDER BY 불사자라벨<>'', 불사자30일검색량 DESC, 정규화", (MIN_VERIFY,)).fetchall()
    write(os.path.join(out, "분류.csv"), HEAD, queue)

    # 시험: 대분류마다 10개(빈값 4, 쇼핑성 3, 정보성 3; 모자라면 아무 라벨). 시드 고정.
    rnd, sample = random.Random(20261223), []
    for cat in sorted({q[1] for q in queue}):
        pool = [q for q in queue if q[1] == cat]
        picked = []
        for label, n in (("", 4), ("쇼핑성", 3), ("정보성", 3)):
            group = [q for q in pool if q[4] == label]
            picked += rnd.sample(group, min(n, len(group)))
        picked += rnd.sample([q for q in pool if q not in picked], 10 - len(picked))
        sample += picked
    rnd.shuffle(sample)
    assert len(sample) == 100
    write(os.path.join(out, "시험.csv"), HEAD + ["정답", "확인주소"],
          [q + ("", "https://search.naver.com/search.naver?query=" + quote(q[0])) for q in sample])

    n = con.execute("SELECT count(*) FROM keywords").fetchone()[0]
    assert n == len(best) and len(queue) <= n
    print("읽은 줄", total, "/ 사전", n, "/ 검증 대상", len(queue), "/ 시험", len(sample))
    print(con.execute("SELECT 유형, count(*) FROM keywords GROUP BY 1").fetchall())
    con.close()


def write(path, head, rows):
    with open(path, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(head)
        w.writerows(rows)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main(sys.argv[1], sys.argv[2])
