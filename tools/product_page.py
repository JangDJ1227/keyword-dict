"""상품 링크 하나를 읽어 글과 상세 이미지를 꺼낸다. ai-helper.py가 쓴다.
사용자가 넣은 주소만 한 번 연다. 사이트가 막으면(403·로봇 확인) 피해 가지 않고 그대로 알린다."""
import gzip, http.client, io, ipaddress, json, re, urllib.error, urllib.request
from html.parser import HTMLParser
from urllib.parse import quote, urljoin, urlsplit, urlunsplit

MAX_HTML, MAX_IMAGE, MAX_IMAGES, MAX_TILES, MAX_TEXT = 6_000_000, 15_000_000, 12, 12, 12_000
TILE_W, TILE_H = 860, 1700
DECOR = re.compile(r"banner|/common/|/header|/icons?/|ico_|icon_|btn_|logo|/event/|_stt_|facebook\.com|\.svg|\.gif\?|spacer|blank\.", re.I)  # 상품과 상관없는 그림
BLOCKED = "이 사이트가 프로그램으로 여는 것을 막았습니다. 상세페이지를 캡처한 이미지나 설명 글을 붙여 넣어 주세요"


class PageError(Exception):
    pass


def check_peer(sock):
    """실제로 연결된 곳이 공개 인터넷인지 본다. 공유기나 이 PC 안의 주소는 읽지 않는다."""
    if not ipaddress.ip_address(sock.getpeername()[0].split("%")[0]).is_global:
        sock.close()
        raise PageError("인터넷에 공개된 상품 주소만 읽을 수 있습니다")


class Http(http.client.HTTPConnection):
    def connect(self):
        super().connect()
        check_peer(self.sock)


class Https(http.client.HTTPSConnection):
    def connect(self):
        super().connect()
        check_peer(self.sock)


class HttpHandler(urllib.request.HTTPHandler):
    def http_open(self, req):
        return self.do_open(Http, req)


class HttpsHandler(urllib.request.HTTPSHandler):
    def https_open(self, req):
        return self.do_open(Https, req)


# 프록시를 거치면 연결된 곳을 확인할 수 없어 쓰지 않는다
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), HttpHandler, HttpsHandler)


def fetch(url, limit, referer=""):
    """→ (내용, 글자 종류, 마지막 주소). 이동한 주소도 같은 검사를 거친다."""
    p = urlsplit(url)
    if p.scheme not in ("http", "https") or not p.hostname or p.username:
        raise PageError("http나 https로 시작하는 상품 주소를 넣어 주세요")
    url = urlunsplit((p.scheme, p.netloc.encode("idna").decode(), quote(p.path, safe="/%:@!$&'()*+,;=~"), quote(p.query, safe="/%:@!$&'()*+,;=~?"), ""))
    head = {"User-Agent": "Mozilla/5.0 (compatible; keyword-dict-helper/1.0)", "Accept-Language": "ko-KR,ko;q=0.9", "Accept-Encoding": "gzip"}
    if referer:
        head["Referer"] = referer
    with opener.open(urllib.request.Request(url, headers=head), timeout=20) as r:
        raw = r.read(limit + 1)
        if r.headers.get("Content-Encoding") == "gzip":
            raw = gzip.GzipFile(fileobj=io.BytesIO(raw)).read(limit + 1)
        if len(raw) > limit:
            raise PageError("페이지가 너무 큽니다")
        return raw, r.headers.get_content_charset(), r.url


class Page(HTMLParser):
    SKIP = {"script", "style", "noscript", "svg", "template", "nav", "footer", "select"}
    VOID = {"img", "meta", "link", "br", "input", "hr", "source", "area", "col", "embed", "wbr"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.meta, self.text, self.images, self.frames, self.ld = {}, [], [], [], []
        self.title, self.skip, self.inside = "", 0, ""

    def handle_starttag(self, tag, attrs):
        a = {k: v or "" for k, v in attrs}
        if tag == "meta":
            name = (a.get("property") or a.get("name", "")).lower()
            if name in ("og:title", "og:description", "og:image", "description", "product:price:amount"):
                self.meta.setdefault(name, a.get("content", ""))
        elif tag == "img":
            src = next((a[k] for k in ("ec-data-src", "data-original", "data-lazy-src", "data-src", "src") if a.get(k) and not a[k].startswith("data:")), "")
            if src:
                self.images.append(src)
        elif tag == "iframe" and a.get("src"):
            self.frames.append(a["src"])
        if tag in ("title", "script"):
            self.inside = "ld" if a.get("type") == "application/ld+json" else tag
        if tag in self.SKIP:
            self.skip += 1

    def handle_endtag(self, tag):
        if tag in ("title", "script"):
            self.inside = ""
        if tag in self.SKIP and self.skip:
            self.skip -= 1

    def handle_data(self, data):
        if self.inside == "ld":
            self.ld.append(data)
        elif self.inside == "title":
            self.title += data
        elif not self.skip and data.strip():
            self.text.append(" ".join(data.split()))


def parse(raw, charset):
    head = re.search(rb"charset=[\"']?([\w-]+)", raw[:4000])
    for enc in (charset, head and head[1].decode(), "utf-8", "cp949"):
        try:
            html = raw.decode(enc)
            break
        except (TypeError, LookupError, UnicodeDecodeError):
            continue
    else:
        html = raw.decode("utf-8", "replace")
    page = Page()
    page.feed(html)
    return page


def product_ld(parts):
    """검색엔진용 상품 정보(JSON-LD)에서 Product만 꺼낸다."""
    found = []
    def walk(x):
        if isinstance(x, list):
            for y in x:
                walk(y)
        elif isinstance(x, dict):
            if "Product" in str(x.get("@type")):
                found.append({k: x[k] for k in ("name", "description", "brand", "category", "material", "size", "color") if x.get(k)})
            walk(x.get("@graph", []))
    for p in parts:
        try:
            walk(json.loads(p))
        except ValueError:
            pass
    return found[:3]


def tiles(raws):
    """긴 상세 이미지를 읽을 수 있는 크기로 자른다. → PNG가 아닌 JPEG 조각들"""
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = 120_000_000
    out = []
    for raw in raws:
        try:
            im = Image.open(io.BytesIO(raw))
            if im.width < 300 or im.height < 200:  # 아이콘·단추
                continue
            im = im.convert("RGB")
        except (OSError, ValueError, Image.DecompressionBombError):
            continue
        if im.width > TILE_W:
            im = im.resize((TILE_W, max(1, im.height * TILE_W // im.width)))
        for top in range(0, im.height, TILE_H):
            if im.height - top < 120 and top:
                break
            buf = io.BytesIO()
            im.crop((0, top, im.width, min(im.height, top + TILE_H))).save(buf, "JPEG", quality=80)
            out.append(buf.getvalue())
    if len(out) > MAX_TILES:  # 앞부분만 보지 않게 고르게 뽑는다
        out = [out[i * len(out) // MAX_TILES] for i in range(MAX_TILES)]
    return out


def read(url):
    """→ {"url", "text", "images": [JPEG], "image_total"}"""
    try:
        raw, charset, final = fetch(url, MAX_HTML)
    except PageError:
        raise
    except urllib.error.HTTPError as e:
        raise PageError(BLOCKED if e.code in (401, 403, 405, 418, 429, 490, 503) else f"상품 페이지를 열지 못했습니다({e.code})") from None
    except (OSError, http.client.HTTPException, ValueError):
        raise PageError("상품 페이지에 연결하지 못했습니다. 주소를 확인해 주세요") from None
    page = parse(raw, charset)
    for src in page.frames[:4]:  # 상세 설명이 따로 든 틀(같은 사이트 것만)
        try:
            inner = urljoin(final, src)
            if urlsplit(inner).hostname.split(".")[-2:] != urlsplit(final).hostname.split(".")[-2:]:
                continue
            r, c, _ = fetch(inner, MAX_HTML, final)
            sub = parse(r, c)
            page.text += sub.text
            page.images += [urljoin(inner, s) for s in sub.images]
        except (PageError, OSError, http.client.HTTPException, ValueError, AttributeError):
            continue
    lines = list(dict.fromkeys(page.text))
    name = re.sub(r"^\[[^\]]*\]\s*|\s*[|:].*$", "", page.meta.get("og:title") or page.title.strip())
    start = next((i for i, x in enumerate(lines) if name and name in x), 0)  # 상품명 앞은 사이트 메뉴다
    text = "\n".join(lines[start:])[:MAX_TEXT]
    if re.search(r"captcha|access denied|보안문자|비정상적인 접근|로봇이 아닙니다", page.title + text[:1500], re.I):
        raise PageError(BLOCKED)
    urls = list(dict.fromkeys(urljoin(final, s) for s in [page.meta.get("og:image", ""), *page.images] if s and not DECOR.search(s)))
    raws = []
    for u in urls[:80]:
        if sum(len(r) > 40_000 for r in raws) >= MAX_IMAGES:
            break
        try:
            got = fetch(u, MAX_IMAGE, final)[0]
            if len(got) > 15_000:
                raws.append(got)
        except (PageError, OSError, http.client.HTTPException, ValueError):
            continue
    facts = {"제목": page.meta.get("og:title") or page.title.strip(), "설명": page.meta.get("og:description") or page.meta.get("description", ""),
             "가격": page.meta.get("product:price:amount", ""), "상품정보": product_ld(page.ld)}
    pics = tiles(raws)
    if len(text) < 80 and not pics:
        raise PageError("페이지에서 상품 내용을 찾지 못했습니다. 캡처한 이미지나 설명 글을 붙여 넣어 주세요")
    return {"url": final, "text": json.dumps(facts, ensure_ascii=False) + "\n" + text, "images": pics}
