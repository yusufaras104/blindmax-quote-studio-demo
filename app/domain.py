"""Quote data, penny-accurate calculations, catalogue checks and safe LaTeX."""
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import re
import uuid

CATALOGUE = [
    {"name": "Honeycomb Pleated Blinds", "system": "Honeycomb", "maxWidth": None,
     "colours": [], "source": "Owner-listed Honeycomb Pleated Blinds category; manufacturing limits unconfirmed."},
    {"name": "BlindMax LX-100 (The Pure Pleat)", "system": "Pleated Blind", "maxWidth": 2000,
     "colours": ["White", "Anthracite", "Mahogany"], "source": "Local LX-100 product record; catalogue prices are placeholders."},
    {"name": "Pleated Fly Screen", "system": "Fly Screen", "maxWidth": None,
     "colours": [], "source": "Product family; exact model and manufacturing limits require confirmation."},
    {"name": "Cassette Awning Fabric", "system": "Awning Fabric", "maxWidth": None,
     "colours": [], "source": "Owner-supplied quotation line; no technical dimensions supplied."},
    {"name": "Installation", "system": "Service", "maxWidth": None,
     "colours": [], "source": "Owner-supplied service line."},
]
FONT_SIZES = {"compact": 9, "standard": 10, "large": 11}


def text(value, limit=300):
    return str(value or "")[:limit].replace("\x00", "")


def number(value, minimum=0, maximum=1000000, integer=False):
    if value is None or str(value).strip() == "":
        return None
    try:
        n = Decimal(str(value).replace(",", "."))
        if not n.is_finite() or n < minimum or n > maximum:
            return None
        if integer and n != n.to_integral_value():
            return None
        return int(n) if integer else float(n)
    except (InvalidOperation, ValueError, TypeError):
        return None


def default_quote():
    today = date.today().isoformat()
    return {
        "id": None,
        "meta": {"number": f"BM-{today.replace('-', '')}-001", "date": today,
                 "validDays": 10, "currency": "GBP", "language":"en"},
        "customer": {k: "" for k in ["name", "company", "address", "postcode", "phone", "email"]},
        "items": [],
        "finance": {"vatEnabled": False, "vatRate": 20, "discount": 0, "deposit": 50},
        "appearance": {"accent": "#89AD24", "fontSize": "standard", "font": "heros",
                       "showDimensions": True, "showUnitPrice": True, "showColour": False,
                       "showQty": True, "header": "dark", "logoSize": 9},
        "terms": {
            "notes": "Measurements and specification are subject to final confirmation before manufacture.",
            "installation": "Installation scope to be confirmed before work begins.",
            "payment": "50% deposit before production; remaining balance payable on delivery.",
            "delivery": "Estimated 7–14 days from deposit, subject to scheduling.",
        },
        "skipped": [],
    }


def normalize_quote(raw):
    if not isinstance(raw, dict):
        raise ValueError("Teklif verisi bir nesne olmalı.")
    raw = import_quote(raw)
    q = default_quote()
    q["id"] = text(raw.get("id"), 64) or None
    for group in ["customer", "terms"]:
        obj = raw.get(group) or {}
        if isinstance(obj, dict):
            for key in q[group]:
                q[group][key] = text(obj.get(key, q[group][key]), 3000 if group == "terms" else 600)
    meta = raw.get("meta") or {}
    q["meta"]["number"] = text(meta.get("number", q["meta"]["number"]), 60)
    try:
        q["meta"]["date"] = date.fromisoformat(str(meta.get("date", q["meta"]["date"]))).isoformat()
    except ValueError:
        pass
    q["meta"]["validDays"] = number(meta.get("validDays", 10), 0, 365, True) or 0
    q["meta"]["currency"] = meta.get("currency") if meta.get("currency") in ["GBP", "EUR", "USD", "TRY"] else "GBP"
    q["meta"]["language"] = "tr" if meta.get("language")=="tr" else "en"
    q["extensions"] = raw.get("extensions",{}) if isinstance(raw.get("extensions",{}),dict) else {}
    entries=raw.get("items") or []
    if not isinstance(entries,list) or len(entries)>200:
        raise ValueError("Bu demo teklif başına en fazla 200 kalem destekler.")
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        item = {key: text(entry.get(key), 180) for key in ["product", "system", "colour"]}
        item["id"] = text(entry.get("id"), 64) or uuid.uuid4().hex
        for key in ["width", "height", "unitPrice"]:
            item[key] = number(entry.get(key), minimum=0 if key=="unitPrice" else 0.01)
        item["quantity"] = number(entry.get("quantity"), 1, 10000, True)
        item["unit"] = "cm" if entry.get("unit") == "cm" else "mm"
        if not item["system"]:
            match=next((c for c in CATALOGUE if c["name"]==item["product"]),None)
            if match:item["system"]=match["system"]
        for key in ["floor","room","note"]:item[key]=text(entry.get(key),1000)
        item["priceMode"]="m2" if entry.get("priceMode")=="m2" else "adet"
        q["items"].append(item)
    finance = raw.get("finance") or {}
    q["finance"]["vatEnabled"] = finance.get("vatEnabled") is True
    for key, default in [("vatRate", 20), ("discount", 0), ("deposit", 50)]:
        val = number(finance.get(key, default), 0, 100)
        q["finance"][key] = val if val is not None else default
    q["terms"]["payment"]=re.sub(r"^%\d+(?:\.\d+)?\s+kapora",f"%{q['finance']['deposit']:g} kapora",q["terms"]["payment"])
    q["terms"]["payment"]=re.sub(r"^\d+(?:\.\d+)?%\s+deposit\b",f"{q['finance']['deposit']:g}% deposit",q["terms"]["payment"])
    look = raw.get("appearance") or {}
    if re.fullmatch(r"#[0-9a-fA-F]{6}", str(look.get("accent", ""))):
        q["appearance"]["accent"] = look["accent"]
    for key in ["showDimensions", "showUnitPrice", "showColour", "showQty"]:
        q["appearance"][key] = look.get(key, q["appearance"][key]) is True
    for key, values in [("fontSize", FONT_SIZES), ("font", ["heros", "adventor"]), ("header", ["dark", "light"])]:
        if look.get(key) in values:
            q["appearance"][key] = look[key]
    q["appearance"]["logoSize"] = number(look.get("logoSize", 9), 6, 14) or 9
    q["skipped"] = [text(v, 100) for v in raw.get("skipped", []) if isinstance(v, str)][:1000]
    return q


def pennies(value):
    return int((Decimal(str(value)) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def percentage(amount, percent):
    return int((Decimal(amount) * Decimal(str(percent)) / 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def calculate(q):
    lines=[]
    for i in q["items"]:
        if i["unitPrice"] is None or i["quantity"] is None:lines.append(None);continue
        amount=Decimal(pennies(i["unitPrice"]))*i["quantity"]
        if i.get("priceMode")=="m2":
            if not i.get("width") or not i.get("height"):lines.append(None);continue
            divisor=100 if i["unit"]=="cm" else 1000
            amount=amount*Decimal(str(i["width"]))*Decimal(str(i["height"]))/Decimal(divisor**2)
        lines.append(int(amount.quantize(Decimal('1'),rounding=ROUND_HALF_UP)))
    complete = bool(lines) and all(v is not None for v in lines)
    subtotal = sum(v or 0 for v in lines)
    discount = percentage(subtotal, q["finance"]["discount"])
    vat = percentage(subtotal - discount, q["finance"]["vatRate"]) if q["finance"]["vatEnabled"] else 0
    total = subtotal - discount + vat
    deposit = percentage(total, q["finance"]["deposit"])
    return dict(lines=lines, subtotal=subtotal, discount=discount, vat=vat, total=total,
                deposit=deposit, balance=total-deposit, complete=complete)


def clarification_cards(q):
    cards = []
    def add(path, label, kind="text", options=None):
        if path not in q["skipped"]:
            cards.append({"path": path, "label": label, "kind": kind, "options": options or []})
    if not q["customer"]["name"]:
        add("customer.name", "Teklif kimin adına hazırlanacak?")
    for idx, item in enumerate(q["items"]):
        prefix = f"items.{idx}."
        if not item["product"]:
            add(prefix+"product", f"{idx+1}. kalem için ürün hangisi?", options=[c["name"] for c in CATALOGUE[:3]])
        if item["quantity"] is None:
            add(prefix+"quantity", f"{idx+1}. kalem kaç adet?", "number", ["1", "2", "4"])
        if item["unitPrice"] is None:
            add(prefix+"unitPrice", f"{idx+1}. kalemin birim fiyatı nedir?", "number")
        requires_dimensions = any(s in (item["product"]+" "+item["system"]).lower() for s in ["blind", "screen", "perde", "sineklik", "honeycomb"])
        if requires_dimensions:
            for key, label in [("width", "genişliği"), ("height", "yüksekliği")]:
                if item[key] is None:
                    add(prefix+key, f"{idx+1}. kalemin {label} kaç {item['unit']}?", "number")
    return cards


def catalogue_warnings(q):
    warnings = []
    for idx, item in enumerate(q["items"]):
        match = next((c for c in CATALOGUE if c["name"] == item["product"]), None)
        if not match:
            continue
        if match["maxWidth"] and item["width"]:
            width = item["width"] * (10 if item["unit"] == "cm" else 1)
            if width > match["maxWidth"]:
                warnings.append(f"{idx+1}. kalem: katalogdaki azami genişlik {match['maxWidth']} mm; girilen ölçüyü doğrulayın.")
        if match["colours"] and item["colour"] and item["colour"] not in match["colours"]:
            warnings.append(f"{idx+1}. kalem: bu renk yerel ürün kaydında doğrulanmamış.")
    return warnings


def tex_escape(value):
    translations = {"\\": r"\textbackslash{}", "&": r"\&", "%": r"\%", "$": r"\$", "#": r"\#",
                    "_": r"\_", "{": r"\{", "}": r"\}", "~": r"\textasciitilde{}", "^": r"\textasciicircum{}"}
    return "".join(translations.get(ch, ch) for ch in str(value or ""))


def latex_document(q):
    calc = calculate(q)
    look = q["appearance"]
    esc = tex_escape
    symbol = {"GBP": r"\pounds", "EUR": r"€", "USD": r"\$", "TRY": "TL "}[q["meta"]["currency"]]
    def money(value):
        return r"\textemdash" if value is None else symbol+f"{value/100:,.2f}"
    def total(key):
        return money(calc[key]) if calc["complete"] else r"\textemdash"
    customer = q["customer"]
    address_lines = [esc(customer[k]) for k in ["name", "company", "address", "postcode"] if customer[k]]
    contact = " / ".join(customer[k] for k in ["phone", "email"] if customer[k])
    if contact:
        address_lines.append(esc(contact))
    if not address_lines:
        address_lines = [r"\textcolor{steel}{Customer details to follow}"]
    columns = ["No.", "Product / service"]
    align = ["p{5mm}", "X"]
    fixed_width = 5
    if look["showQty"]:
        columns.append("Qty"); align.append(r">{\raggedleft\arraybackslash}p{7mm}"); fixed_width+=7
    if look["showDimensions"]:
        columns.append("Dimensions"); align.append("p{31mm}"); fixed_width+=31
    if look["showColour"]:
        columns.append("Colour"); align.append("p{18mm}"); fixed_width+=18
    if look["showUnitPrice"]:
        columns.append("Unit price"); align.append(r">{\raggedleft\arraybackslash}p{23mm}"); fixed_width+=23
    columns.append("Line total"); align.append(r">{\raggedleft\arraybackslash}p{23mm}"); fixed_width+=23
    align[1]=r"p{\dimexpr\linewidth-"+str(fixed_width)+"mm-"+str(2*(len(columns)-1))+r"\tabcolsep\relax}"
    rows = []
    for n, item in enumerate(q["items"]):
        location=" / ".join(filter(None,[item.get("floor"),item.get("room")]))
        description=esc(item["product"]) or r"\textemdash"
        if location:description+=r"\newline {\footnotesize "+esc(location)+"}"
        cells = [str(n+1), description]
        if look["showQty"]:
            cells.append(str(item["quantity"]) if item["quantity"] is not None else r"\textemdash")
        if look["showDimensions"]:
            dim = lambda key: f"{item[key]:g}" if item[key] is not None else "?"
            cells.append(esc(f"{dim('width')} × {dim('height')} {item['unit']}") if item["width"] is not None or item["height"] is not None else r"\textemdash")
        if look["showColour"]:
            cells.append(esc(item["colour"]) or r"\textemdash")
        if look["showUnitPrice"]:
            cells.append((money(pennies(item["unitPrice"]))+(r" / m$^2$" if item.get("priceMode")=="m2" else "")) if item["unitPrice"] is not None else r"\textemdash")
        cells.append(money(calc["lines"][n]))
        rows.append((r"\rowcolor{zebra} " if n % 2 == 0 else "")+" & ".join(cells)+r" \\[2.5mm]")
    if not rows:
        rows = [r"\multicolumn{"+str(len(columns))+r"}{l}{Add a product or service to begin.} \\"]
    summary = ["Subtotal & "+total("subtotal")+r" \\"]
    if q["finance"]["discount"] > 0:
        summary.append(f"Discount ({q['finance']['discount']:g}\\%) & -"+total("discount")+r" \\")
    if q["finance"]["vatEnabled"]:
        summary.append(f"VAT ({q['finance']['vatRate']:g}\\%) & "+total("vat")+r" \\")
    summary += [r"\midrule \textbf{Quotation total} & \textbf{"+total("total")+r"} \\",
                f"Deposit ({q['finance']['deposit']:g}\\%) & "+total("deposit")+r" \\",
                "Balance & "+total("balance")+r" \\"]
    valid = date.fromisoformat(q["meta"]["date"]) + timedelta(days=q["meta"]["validDays"])
    issued = date.fromisoformat(q["meta"]["date"]).strftime("%d %B %Y")
    terms = "\n".join(r"\textbf{"+label+r"} "+esc(q["terms"][key])+r"\par\vspace{1.5mm}" for label,key in
                      [("Payment.","payment"),("Delivery.","delivery"),("Installation.","installation")] if q["terms"][key])
    accent = look["accent"].lstrip("#")
    font = "texgyreadventor" if look["font"] == "adventor" else "texgyreheros"
    bg, fg = ("ink", "white") if look["header"] == "dark" else ("zebra", "ink")
    source = r'''\documentclass[10pt,a4paper]{article}
\usepackage[a4paper,left=17mm,right=17mm,top=13mm,bottom=20mm,footskip=10mm]{geometry}
\usepackage{fontspec}
\setmainfont{@@FONT@@}[Extension=.otf,UprightFont=*-regular,BoldFont=*-bold,ItalicFont=*-italic,BoldItalicFont=*-bolditalic]
\usepackage[table]{xcolor}
\usepackage{graphicx,tikz,tabularx,longtable,booktabs,array,ragged2e,fancyhdr,lastpage}
\definecolor{ink}{HTML}{17171A}
\definecolor{accent}{HTML}{@@ACCENT@@}
\definecolor{steel}{HTML}{64666A}
\definecolor{zebra}{HTML}{F2F3EF}
\setlength{\parindent}{0pt}
\setlength{\parskip}{0pt}
\renewcommand{\arraystretch}{1.15}
\pagestyle{fancy}\fancyhf{}
\renewcommand{\headrulewidth}{0pt}
\fancyfoot[L]{\fontsize{7}{9}\selectfont\color{steel}blindmax.co.uk\quad info@blindmax.co.uk\quad +44 7444 698956\\7 Haylett Gardens, Kingston, Surrey KT1 2EP, UK}
\fancyfoot[R]{\fontsize{7}{9}\selectfont\color{steel}@@NUMBER@@\\Page \thepage\ of \pageref{LastPage}}
\newcommand{\sectionrule}[1]{\par\vspace{5mm}{\bfseries\fontsize{11}{13}\selectfont #1}\par\vspace{1mm}{\color{accent}\hrule height 1pt}\vspace{3mm}}
\begin{document}
\fontsize{@@SIZE@@}{@@LEADING@@}\selectfont
\begin{tikzpicture}
\fill[@@BG@@] (0,0) rectangle (\linewidth,2cm);
\fill[accent] (0,-0.07cm) rectangle (\linewidth,0);
\node[anchor=west,fill=ink,inner sep=2pt] at (0.4cm,1.3cm){\includegraphics[height=@@LOGOSIZE@@mm]{logo.png}};
\node[anchor=west,text=@@FG@@] at (0.4cm,0.45cm){\fontsize{7}{9}\selectfont MADE-TO-MEASURE FLY SCREENS \& BLINDS};
\node[anchor=east,text=accent] at (\linewidth-0.4cm,1.15cm){\bfseries\fontsize{18}{20}\selectfont QUOTATION};
\end{tikzpicture}
\par\vspace{6mm}
\begin{tabularx}{\linewidth}{@{}X r@{}}
{\footnotesize\color{steel}PREPARED FOR} & {\footnotesize\color{steel}QUOTE NUMBER}\\[1mm]
\begin{minipage}[t]{0.54\linewidth}@@CUSTOMER@@\end{minipage} & \begin{minipage}[t]{0.38\linewidth}\raggedleft\textbf{@@NUMBER@@}\\[3mm]Issued: @@ISSUED@@\\Valid until: @@VALID@@\end{minipage}
\end{tabularx}
\sectionrule{Product \& Service Schedule}
{\small\setlength{\tabcolsep}{3pt}
\begin{longtable}{@{}@@ALIGN@@@{}}
\toprule\rowcolor{ink}@@HEADERS@@\\[2mm]\midrule
\endfirsthead
\toprule\rowcolor{ink}@@HEADERS@@\\[2mm]\midrule
\endhead
@@ROWS@@
\bottomrule
\end{longtable}}
\par\vspace{2mm}{\footnotesize\color{steel}All prices are in @@CURRENCY@@. @@DRAFT@@}\par\vspace{3mm}
\hfill\begin{tabular}{@{}l r@{}}@@SUMMARY@@\end{tabular}
\sectionrule{Specification \& Terms}
\begin{tabularx}{\linewidth}{@{}X@{\hspace{9mm}}X@{}}
\begin{minipage}[t]{\linewidth}\small @@NOTES@@\end{minipage}&
\begin{minipage}[t]{\linewidth}\small @@TERMS@@\end{minipage}
\end{tabularx}
\sectionrule{Customer Acceptance}
\small I confirm that the specification, scope of work and quotation terms above are acceptable, and authorise BLINDMAX to proceed upon receipt of the deposit.
\par\vspace{7mm}
\begin{tabularx}{\linewidth}{@{}X@{\hspace{12mm}}X@{}}
\rule{\linewidth}{0.3pt} & \rule{\linewidth}{0.3pt}\\
{\footnotesize\color{steel}Customer signature} & {\footnotesize\color{steel}Date}\\[5mm]
\rule{\linewidth}{0.3pt} & \rule{\linewidth}{0.3pt}\\
{\footnotesize\color{steel}Print name} & {\footnotesize\color{steel}On behalf of BLINDMAX}
\end{tabularx}
\end{document}
'''
    values = dict(FONT=font, ACCENT=accent, BG=bg, FG=fg, LOGOSIZE=str(look["logoSize"]),
                  SIZE=str(FONT_SIZES[look["fontSize"]]), LEADING=str(FONT_SIZES[look["fontSize"]]+2),
                  NUMBER=esc(q["meta"]["number"]), CUSTOMER=r"\\[1mm]".join(address_lines),
                  ISSUED=esc(issued), VALID=esc(valid.strftime("%d %B %Y")), ALIGN=" ".join(align),
                  HEADERS=" & ".join(r"{\color{white}\footnotesize "+esc(c)+"}" for c in columns),
                  ROWS="\n".join(rows), SUMMARY="\n".join(summary), CURRENCY=q["meta"]["currency"],
                  DRAFT="Draft: pricing fields remain incomplete." if not calc["complete"] else "",
                  NOTES=esc(q["terms"]["notes"]).replace("\n",r"\par "), TERMS=terms)
    # Single substitution pass: user data cannot introduce template placeholders.
    if q["meta"].get("language")=="tr":
        # Translate static template strings only, before substituting any user text.
        for english,turkish in sorted(TR_LABELS.items(),key=lambda x:-len(x[0])):
            source=source.replace(english,turkish)
        for key in ["HEADERS","SUMMARY","DRAFT","TERMS"]:
            for english,turkish in sorted(TR_LABELS.items(),key=lambda x:-len(x[0])):values[key]=values[key].replace(english,turkish)
        if not address_lines or address_lines==[r"\textcolor{steel}{Customer details to follow}"]:values["CUSTOMER"]=r"\textcolor{steel}{Alıcı bilgileri daha sonra eklenecek}"
        values["ISSUED"]=date.fromisoformat(q["meta"]["date"]).strftime("%d.%m.%Y")
        values["VALID"]=valid.strftime("%d.%m.%Y")
    return re.sub(r"@@([A-Z]+)@@", lambda m: values[m[1]], source)


TR_LABELS={
r"MADE-TO-MEASURE FLY SCREENS \& BLINDS":"ÖLÇÜYE ÖZEL SİNEKLİK VE PERDE SİSTEMLERİ",
"QUOTATION":"FİYAT TEKLİFİ","PREPARED FOR":"ALICI BİLGİLERİ","QUOTE NUMBER":"TEKLİF NUMARASI",
r"Product \& Service Schedule":"Ürün ve Hizmet Listesi","Product / service":"Ürün / hizmet",
r"Specification \& Terms":"Özellikler ve Koşullar","Customer Acceptance":"Müşteri Onayı",
"I confirm that the specification, scope of work and quotation terms above are acceptable, and authorise BLINDMAX to proceed upon receipt of the deposit.":"Yukarıdaki ürün özelliklerini, iş kapsamını ve teklif koşullarını kabul ediyor, kapora sonrasında BLINDMAX tarafından işleme alınmasını onaylıyorum.",
"Customer signature":"Müşteri imzası","Print name":"Ad soyad","On behalf of BLINDMAX":"BLINDMAX adına",
"Issued:":"Tarih:","Valid until:":"Geçerlilik:","Dimensions":"Ölçüler","Colour":"Renk","Unit price":"Birim fiyat","Line total":"Tutar","Qty":"Adet",
"Subtotal":"Ara toplam","Discount":"İndirim","Quotation total":"Genel toplam","Deposit":"Kapora","Balance":"Kalan bakiye","VAT":"KDV",
"Payment.":"Ödeme.","Delivery.":"Teslimat.","Installation.":"Montaj.","Draft: pricing fields remain incomplete.":"Taslak: fiyat bilgileri tamamlanmamıştır.",
"Add a product or service to begin.":"Başlamak için ürün veya hizmet ekleyin.","All prices are in":"Tüm fiyatların para birimi:","Page ":"Sayfa "," of ":" / "}

TR_TERMS={"notes":"Ölçü ve ürün özellikleri üretim öncesinde teyit edilecektir.","installation":"Ürünlerin tedariki ve kurulumu BlindMax tarafından yapılacaktır.","payment":"%50 kapora üretim öncesinde, kalan bakiye teslimatta ödenir.","delivery":"Tahmini teslimat, kapora sonrasında planlamaya bağlı olarak 7–14 gündür."}

def import_quote(raw):
    if not isinstance(raw,dict):raise ValueError('JSON bir teklif nesnesi içermeli.')
    if raw.get('schema') and raw['schema'] not in ['blindmax.stor.quote.backup','blindmax.quote-studio','blindmax.tr.stor.quote','blindmax-tr-stor-quote-backup']:
        # Legacy app used a different schema label: validate shape below instead.
        if 'quote' not in raw:raise ValueError('Desteklenmeyen JSON şeması.')
    if 'quote' in raw:
        if raw.get('version',1) not in [1,2,3]:raise ValueError('Bu yedek sürümü desteklenmiyor.')
        raw=raw['quote']
    if not isinstance(raw,dict):raise ValueError('Teklif nesnesi bulunamadı.')
    if 'rows' in raw:
        rows=raw['rows']
        if not isinstance(rows,list) or len(rows)>200:raise ValueError('Ölçü listesi en fazla 200 satır olmalı.')
        q=default_quote();q['meta'].update(number=raw.get('quoteNo',q['meta']['number']),date=raw.get('date',q['meta']['date']),language='tr',currency='TRY')
        q['customer'].update(name=raw.get('customer',''),address=raw.get('address',''),phone=raw.get('phone',''),email=raw.get('email',''))
        q['terms']={**TR_TERMS,'notes':raw.get('notes','')};q['finance']['deposit']=0;q['appearance'].update(showColour=True,fontSize='compact')
        q['items']=[{'id':r.get('id'),'product':r.get('product','Stor Perde'),'system':'Roller Blind','width':r.get('width'),'height':r.get('height'),'unit':'cm','quantity':r.get('qty'),'colour':r.get('color',''),'unitPrice':r.get('price'),'priceMode':r.get('priceMode','adet'),'floor':r.get('floor',''),'room':r.get('room',''),'note':r.get('note','')} for r in rows if isinstance(r,dict)]
        q['extensions']={'importedStorQuote':raw};return q
    if raw and not any(k in raw for k in ['items','meta','customer','finance','terms','appearance']):raise ValueError('Bu dosyada teklif verisi bulunamadı.')
    return raw
