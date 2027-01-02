#!/usr/bin/env python3
"""Writes an .xlsx file with every chance and number of the Focus garden, read from the app itself.

  python3 write-the-numbers-into-a-sheet.py OUT.xlsx

Sheets: what is where, every climate with its real places, their views, every kind of weather, the days of each at each
place by year and by month, the hunt for rare sights, the weather that the app uses, species and colors, rare trees, the
ages of a tree, rules, birds. What the app has and what is only planned is marked.
Chances are formulas, so a changed number shows at once what it does. The app does not read the file.
Places and views come from .tools/count-real-climates/places-and-views.json, their days from days-of-every-weather.json
beside it, and the kinds of weather from KINDS below. When the app gets one, give it the ID of the app there.
Every page links to its part of .docs/focus-garden-flow.md, and the first page also to the screens and the code.
Needs Node 22.18 or later, and Python with openpyxl.
"""
import argparse
import json
import subprocess
from pathlib import Path

from openpyxl import Workbook
from openpyxl.formatting.rule import ColorScaleRule
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter as letter
from openpyxl.worksheet.table import Table

HEAD, RARITY = PatternFill("solid", fgColor="F0EBE0"), {"Common": ("Thường", "F4F4F4"), "Rare": ("Hiếm", "D5E8EF"), "Epic": ("Sử thi", "F9E2A8"), "Mythic": ("Thần thoại", "E3D5FA")}
WEATHERS = ["cloud", "rain", "drizzle", "mist", "wind", "dust", "heat", "storm", "snow"]
CONDITION = {
    "rainbow": "Trời vừa tạnh mưa trong 1 giờ, mặt trời cao dưới 42°", "aurora": "Trời quang, 21–3 giờ, trời tối hẳn",
    "meteors": "10 đêm có mưa sao băng, trời quang, tối hẳn", "petals": "Ban ngày 4–12 tháng 4, không mưa", "hail": "Đang giông, hoặc mưa lúc 11–19 giờ",
    "blizzard": "Đang có tuyết", "sandstorm": "Đang có bụi hoặc gió", "storm": "Không quay số: có khi thời tiết vùng đó đang giông", "snow": "Không quay số: có khi thời tiết vùng đó đang tuyết",
}
BEARS = {
    "acorn": "Quả sồi", "keys": "Quả có cánh", "ginkgo": "Quả bạch quả", "fig": "Sung", "apple": "Táo", "mandarin": "Quýt", "lemon": "Chanh vàng", "peach": "Đào", "plum": "Mận", "pear": "Lê",
    "starfruit": "Khế", "oakStar": "Hoa sao", "cherry": "Hoa anh đào", "wisteria": "Hoa tử đằng", "flame": "Hoa phượng", "cassia": "Hoa muồng", "bells": "Hoa chuông", "magnolia": "Hoa mộc lan",
    "lotus": "Hoa sen", "catkin": "Hoa đuôi sóc", "pussy": "Nụ liễu tơ", "plume": "Bông lau", "barrel": "Nón tròn", "longCone": "Nón dài", "rosette": "Nón hoa hồng", "globes": "Quả cầu", "crystal": "Nón pha lê", "dates": "Chà là", "coconut": "Quả dừa",
    "puff": "Hoa bông tròn", "olives": "Ô liu", "smallKeys": "Quả có cánh", "berries": "Quả mọng xanh",
}
STORY = {
    "nest": ("Làm tổ", "Mang cành về 4 lần, nằm nghỉ rồi bay đi. Sau đó tổ có sẵn và nó có thể quay về"), "sit": ("Đậu hót", "Đứng trong cỏ, hót, rồi bay đi"),
    "pair": ("Đi một đôi", "Hai con cùng loài"), "ground": ("Kiếm ăn", "Mổ tìm thức ăn trong cỏ"), "pass": ("Bay ngang", "Một hoặc hai con, cú thì một"), "hunt": ("Cú đi săn", "Lượn rồi lao xuống cỏ"),
}

REPO = "https://github.com/wisjoycomm/life-gamification/blob/main/"
DOCS, DESIGN, FOCUS, STORE = REPO + ".docs/focus-garden-flow.md", REPO + "design/lifeos-rpg-screens.figcraft", "web/src/ui/focus/", "web/src/store/"
# Every page: what is in it, its part of the docs (anchor, name), the screens in the FigCraft file, and the code.
PAGES = {
    "Khí hậu và nơi": ("15 nhóm khí hậu, mỗi nhóm nhiều nơi có thật; cây, nhiệt độ, nơi nào đang có trong app", "places", "6. Vùng đất", "S3i, S3j, S14c; hàng C2", STORE + "places.ts"),
    "Góc nhìn": ("Mỗi nơi đứng ở những chỗ nào, chỗ nào đã vẽ", "places", "6. Vùng đất", "S3i, S3j; hàng C2", FOCUS + "garden-place.ts"),
    "Kiểu thời tiết": ("Mọi kiểu thời tiết và ánh sáng: trông ra sao, khi nào có, ở đâu, đã làm chưa", "hunt", "4. Thời tiết và săn cảnh hiếm", "S14b", FOCUS + "weather.ts"),
    "Nơi × thời tiết": ("Một năm bao nhiêu ngày gặp từng kiểu ở từng nơi, số liệu thật", "hunt", "4. Thời tiết và săn cảnh hiếm", "Chưa có màn", ".tools/count-real-climates/days-of-every-weather.json"),
    "Nơi theo tháng": ("Tháng nào gặp gì ở từng nơi", "hunt", "4. Thời tiết và săn cảnh hiếm", "Chưa có màn", ".tools/count-real-climates/days-of-every-weather.json"),
    "Săn cảnh hiếm": ("App đang dùng: mỗi cảnh ở mỗi vùng, điều kiện, tỉ lệ theo độ dài phiên, độ hiếm", "hunt", "4. Thời tiết và săn cảnh hiếm", "S3k, S13b; trường hợp 14", FOCUS + "climate.ts"),
    "Thời tiết theo tháng": ("App đang dùng: mọi vùng, 12 tháng và 4 buổi", "hunt", "4. Thời tiết và săn cảnh hiếm", "S3, S3k", FOCUS + "climate.ts"),
    "Loài và màu": ("Mọi loài và màu cây, hoa quả, cơ hội ở Free, Premium và hạt bí ẩn", "tree", "3. Từ hạt tới cây", "S3h, S13c", FOCUS + "garden-pcg.ts"),
    "Cây hiếm": ("Dáng hiếm, điều kỳ diệu và bậc của cây", "tree", "3. Từ hạt tới cây", "S13a, S13c", FOCUS + "garden-pcg.ts"),
    "Giai đoạn lớn": ("Bao nhiêu phút thì tới giai đoạn nào", "tree", "3. Từ hạt tới cây", "Trang A, hàng Cây lớn lên thế nào", FOCUS + "garden-pcg.ts"),
    "Luật": ("Các con số của phiên, héo, chết, giọt sương, thẻ", "wither", "2. Bỏ cuộc, héo và chết", "Trang A và B", STORE + "focus.ts"),
    "Chim ghé": ("Chim làm gì và hay gặp tới đâu", "flow", "1. Luồng chính", "S3", FOCUS + "visits.ts"),
}


class Page:
    def __init__(self, book, name, widths):
        self.sheet, self.row = book.create_sheet(name), 1
        for i, width in enumerate(widths, 1):
            self.sheet.column_dimensions[letter(i)].width = width
        if name in PAGES:
            self.link(1, 1, f"Luật, màn hình và code: docs, mục {PAGES[name][2]}", f"{DOCS}#{PAGES[name][1]}")
            self.row = 2

    def link(self, row, column, text, address):
        cell = self.sheet.cell(row, column, text)
        cell.hyperlink, cell.font = address, Font(color="3730A3", underline="single")

    def note(self, text):
        self.sheet.cell(self.row, 1, text)
        self.row += 1

    def value(self, name, value, pattern):
        """A number that formulas read. Returns its address."""
        self.sheet.cell(self.row, 1, name).font = Font(bold=True)
        cell = self.sheet.cell(self.row, 2, value)
        cell.number_format, cell.fill = pattern, PatternFill("solid", fgColor="FFF8DC")
        self.row += 1
        return f"$B${self.row - 1}"

    def table(self, name, head, rows, patterns=None, title=None, wrap=()):
        """`rows`: lists, or a function that gets the number of its row. Returns the number of the first record."""
        if self.row > 1:
            self.row += 1
        if title:
            self.sheet.cell(self.row, 1, title).font = Font(bold=True, size=12)
            self.row += 1
        top = self.row
        for i, text in enumerate(head, 1):
            cell = self.sheet.cell(top, i, text)
            cell.fill, cell.font, cell.alignment = HEAD, Font(bold=True), Alignment(wrap_text=True, vertical="top")
        for record in rows:
            self.row += 1
            for i, value in enumerate(record(self.row) if callable(record) else record, 1):
                cell = self.sheet.cell(self.row, i, value)
                if patterns and patterns.get(i):
                    cell.number_format = patterns[i]
                cell.alignment = Alignment(vertical="top", wrap_text=i in wrap)
                for words, color in RARITY.values():
                    if value == words:
                        cell.fill = PatternFill("solid", fgColor=color)
        self.sheet.add_table(Table(displayName=name, ref=f"A{top}:{letter(len(head))}{self.row}"))
        self.row += 1
        return top + 1


def hunt(book, n):
    page = Page(book, "Săn cảnh hiếm", [22, 13, 12, 11, 12, 46, 12, 9, 9, 9, 9, 9])
    page.note("Đủ điều kiện trước, rồi mới quay số. Cứ 15 phút quay một lần, lần sau dễ trúng hơn lần trước: 1, 2, 3, 4, 5, 6 phần trong 21.")
    page.note("Cột 15–90 phút: cơ hội khi điều kiện đúng suốt phiên. Gặp mỗi năm: một phiên 90 phút mỗi ngày, giờ bất kỳ từ 7 đến 23 giờ.")
    page.note("Sửa ô vàng hoặc số ngày là các cột % đổi theo. Cột Gặp mỗi năm và Độ hiếm lấy từ app, không đổi theo. App không đọc file này.")
    page.row += 1
    most = page.value("Trần may mắn cả phiên", n["most"], "0%")
    page.value("Quay số mỗi (phút)", n["rollMinutes"], "0")

    def record(region, sight):
        def at(row):
            level, chance = f"E{row}", lambda rolls: "=1-" + "*".join(f"(1-E{row}*{i}/21)" for i in range(1, rolls + 1))
            fixed = sight["id"] in ("meteors", "petals")
            days = 10 if sight["id"] == "meteors" else sight["days"]
            luck = (f"={most}" if fixed else f"=MIN({most},G{row}/365)") if sight["rolled"] else None
            return [region["region"], n["label"][sight["id"]], RARITY[sight["rarity"]][0], sight["yearly"], luck, CONDITION[sight["id"]], days, *([chance(k) for k in (1, 2, 3, 4, 6)] if sight["rolled"] else [None] * 5)]
        return at
    first = page.table("San", ["Vùng", "Cảnh", "Độ hiếm", "Gặp mỗi năm (lần)", "Mức may mắn", "Điều kiện trước", "Ngày thật mỗi năm", "15 phút", "30 phút", "45 phút", "60 phút", "90 phút"],
                       [record(region, sight) for region in n["regions"] for sight in region["sights"]], {4: "0.00", 5: "0.0%", 7: "0.0", 8: "0.0%", 9: "0.0%", 10: "0.0%", 11: "0.0%", 12: "0.0%"}, wrap=(6,))
    page.sheet.freeze_panes = f"C{first}"


def weather(book, n):
    page = Page(book, "Thời tiết theo tháng", [22, 13, *[8] * 12, 10, 9, 9, 9, 9])
    page.note("Trong 100 giờ của tháng đó có bao nhiêu giờ là thời tiết này. Đếm từ báo cáo hằng giờ của NOAA, 2020–2024 (Sa Pa 2015–2024). Thời tiết đổi mỗi 3 giờ.")
    page.note("Đêm, Sáng, Ngày, Tối: so với mức trung bình của nó. 150% là hay gặp gấp rưỡi. Trống là đều cả ngày.")
    rows = []
    for region in n["regions"]:
        kinds = [kind for kind in WEATHERS if any(region["shares"].get(kind, []))]
        for kind in kinds:
            parts = region["parts"].get(kind)
            rows.append(lambda row, region=region, kind=kind, parts=parts: [region["region"], n["label"][kind], *[share / 1000 for share in region["shares"][kind]], f"=AVERAGE(C{row}:N{row})", *([part / 100 for part in parts] if parts else [None] * 4)])
        rows.append(lambda row, region=region, many=len(kinds): [region["region"], n["label"]["clear"], *[f"=1-SUM({letter(c)}{row - many}:{letter(c)}{row - 1})" for c in range(3, 15)], f"=AVERAGE(C{row}:N{row})", None, None, None, None])
    first = page.table("ThoiTiet", ["Vùng", "Thời tiết", *[f"Th {i}" for i in range(1, 13)], "Cả năm", "Đêm 22–5", "Sáng 5–10", "Ngày 10–17", "Tối 17–22"], rows, {**{i: "0.0%" for i in range(3, 16)}, **{i: "0%" for i in range(16, 20)}})
    page.sheet.freeze_panes = f"C{first}"


PLAN = Path(__file__).parents[1] / "count-real-climates"
# Every kind of weather and light: group, name, its ID in the app (None: not built), what one sees, when it comes, and
# the places that have it where no station reports it ("counted": from the days of count-every-weather-of-many-places.py).
NORTH = "inari fairbanks yellowknife yakutsk svalbard nuuk reykjavik southpole"
KINDS = {
    "clear": ("Trời", "Trời quang", "clear", "Nắng, ít mây trắng", "Hơn 2/3 giờ sáng trong ngày không kín mây", "counted"),
    "mixed": ("Trời", "Nắng xen mây", None, "Bóng mây chạy trên đồng cỏ", "Lúc nắng lúc mây", "counted"),
    "cloud": ("Trời", "Mây", "cloud", "Trời xám, ánh sáng đều", "Hơn 2/3 giờ sáng kín mây", "counted"),
    "fog": ("Trời", "Sương", "mist", "Xa mờ dần, chỉ còn cây gần", "Nhìn xa dưới 1 km vì hơi nước", "counted"),
    "haze": ("Trời", "Mù khô", None, "Trời đục, mặt trời thành đĩa cam", "Khói hoặc bụi mịn lơ lửng, trời khô", "counted"),
    "drizzle": ("Mưa", "Mưa phùn", "drizzle", "Hạt rất nhỏ, gần như đứng yên", "Mây thấp, ẩm", "counted"),
    "rain": ("Mưa", "Mưa", "rain", "Mưa đều, lá ướt bóng", "Theo khí hậu và mùa", "counted"),
    "downpour": ("Mưa", "Mưa như trút", None, "Màn nước trắng, suối dâng, vũng nước", "Mưa to, hay gặp buổi chiều vùng nhiệt đới", "counted"),
    "sunShower": ("Mưa", "Mưa bóng mây", None, "Nắng vàng xuyên qua mưa", "Đang mưa mà trời không kín mây", "counted"),
    "storm": ("Mưa", "Giông", "storm", "Chớp, mưa nặng, gió", "Theo khí hậu và mùa", "counted"),
    "dryStorm": ("Mưa", "Giông khô", None, "Chớp xa ở chân trời, không mưa", "Có sấm mà không có mưa tại chỗ", "counted"),
    "hurricane": ("Mưa", "Bão lớn", None, "Cây nghiêng hẳn, mưa bay ngang", "Gió từ 118 km/giờ", "counted"),
    "funnel": ("Mưa", "Vòi rồng", None, "Cột xoáy ở rất xa", "Trạm nhìn thấy, rất hiếm", "counted"),
    "rainbow": ("Mưa", "Cầu vồng", "rainbow", "Vòng cung bảy màu đối diện mặt trời", "Vừa tạnh mưa trong 1 giờ, mặt trời cao dưới 42°. Số ngày là ngày CÓ THỂ có", "counted"),
    "snow": ("Băng tuyết", "Tuyết", "snow", "Bông tuyết, đất trắng dần", "Theo khí hậu và mùa", "counted"),
    "heavySnow": ("Băng tuyết", "Tuyết dày", None, "Bông to, cành trĩu xuống", "Tuyết rơi mạnh", "counted"),
    "blizzard": ("Băng tuyết", "Bão tuyết", "blizzard", "Trắng xóa, gió giật", "Tuyết, gió từ 56 km/giờ, nhìn xa dưới 800 m", "counted"),
    "driftingSnow": ("Băng tuyết", "Tuyết cuốn", None, "Dải tuyết chạy sát mặt đất", "Gió thổi tuyết đã rơi", "counted"),
    "sleet": ("Băng tuyết", "Mưa tuyết", None, "Nửa mưa nửa tuyết", "Quanh 0–2 °C", "counted"),
    "freezingRain": ("Băng tuyết", "Mưa băng", None, "Cành bọc lớp băng trong như kính", "Mưa rơi trên mặt dưới 0 °C", "counted"),
    "icePellets": ("Băng tuyết", "Hạt băng", None, "Hạt trong nảy trên cỏ", "Mưa đông lại trước khi chạm đất", "counted"),
    "hail": ("Băng tuyết", "Mưa đá", "hail", "Viên đá trắng nảy trên đất", "Đang giông, hoặc mưa rào buổi chiều", "counted"),
    "frost": ("Băng tuyết", "Sương muối", None, "Viền trắng trên cỏ và lá lúc sớm", "Đêm quang, lặng gió, từ -15 tới 0 °C", "counted"),
    "rimeFog": ("Băng tuyết", "Sương đóng băng", None, "Cây phủ gai băng trắng", "Sương mù khi dưới 0 °C", "counted"),
    "diamondDust": ("Băng tuyết", "Bụi kim cương", None, "Tinh thể lấp lánh giữa trời xanh", "Rất lạnh, trời quang", "counted"),
    "deepCold": ("Băng tuyết", "Rét cắt", None, "Hơi thở thành khói, khói bếp đứng thẳng", "Từ -25 °C trở xuống", "counted"),
    "wind": ("Gió, cát", "Gió", "wind", "Cỏ rạp từng đợt, lá bay", "Gió từ 31 km/giờ", "counted"),
    "gale": ("Gió, cát", "Gió giật", None, "Cành cong, bụi và lá cuốn", "Gió từ 63 km/giờ", "counted"),
    "dust": ("Gió, cát", "Bụi cát", "dust", "Trời vàng nhạt", "Gió đưa bụi, đất khô", "counted"),
    "sandstorm": ("Gió, cát", "Bão cát", "sandstorm", "Tường cát cam tràn tới, rồi mờ hẳn", "Gió mạnh trên đất khô, nhìn xa dưới 1 km", "counted"),
    "dustDevil": ("Gió, cát", "Lốc bụi", None, "Cột bụi nhỏ xoay qua đồng", "Trưa nắng gắt, đất trống", "counted"),
    "heat": ("Nóng", "Nắng gắt", "heat", "Màu cháy nắng, bóng ngắn", "Từ 35 °C", "counted"),
    "shimmer": ("Nóng", "Hơi nóng rung rinh", None, "Chân trời rung như mặt nước", "Từ 32 °C, trời khô, nắng cao, ít gió", "counted"),
    "clearNight": ("Bầu trời", "Dải Ngân Hà", None, "Dải sao sáng vắt ngang trời", "Đêm tối hẳn, không mây. Số ngày là đêm CÓ THỂ thấy, chưa trừ đêm có trăng", "counted"),
    "midnightSun": ("Bầu trời", "Mặt trời nửa đêm", None, "Nắng vàng lúc 0 giờ", "Mùa hè trên vòng cực. Tính theo vĩ độ", "counted"),
    "polarNight": ("Bầu trời", "Đêm vùng cực", None, "Trưa mà trời xanh thẫm", "Mùa đông trên vòng cực. Tính theo vĩ độ", "counted"),
    "aurora": ("Bầu trời", "Cực quang", "aurora", "Màn sáng xanh lá và tím", "Trời quang, tối hẳn, gần cực", NORTH),
    "meteors": ("Bầu trời", "Sao băng", "meteors", "Vệt sáng qua trời", "10 đêm có mưa sao băng, trời quang", "*"),
    "halo": ("Bầu trời", "Quầng mặt trời", None, "Vòng tròn sáng quanh mặt trời", "Mây mỏng có tinh thể băng", "*"),
    "moonbow": ("Bầu trời", "Cầu vồng trăng", None, "Vòng cung trắng nhạt trong đêm", "Trăng gần tròn, có mưa hoặc thác", "hilo reykjavik cusco ireland faroe"),
    "cloudSea": ("Bầu trời", "Biển mây", None, "Đứng trên mây, đỉnh núi thành đảo", "Sáng sớm, núi cao, mây thấp trong thung lũng", "mucangchai chiangmai cusco kathmandu alps danang nairobi sanfrancisco hokkaido"),
    "petals": ("Theo mùa", "Mưa hoa", "petals", "Cánh hoa bay trong gió", "Tuần hoa nở rộ, ban ngày, không mưa", "kyoto hangzhou seoul provence nairobi"),
    "redLeaves": ("Theo mùa", "Mưa lá", None, "Lá đỏ, lá vàng rơi dày", "Vài tuần mùa thu", "quebec vermont hokkaido seoul kyoto bavaria mongolia fairbanks yellowknife ushuaia inari"),
    "glowSea": ("Theo mùa", "Biển phát sáng", None, "Sóng lóe xanh trong đêm", "Đêm tối, nước ấm có tảo sáng", "maldives phuket florida halong"),
    "iceDrift": ("Theo mùa", "Băng trôi", None, "Tảng băng lững lờ trên nước", "Cuối đông và mùa hè vùng cực", "svalbard nuuk reykjavik quebec yellowknife"),
}
DRAWN = {"Sồi", "Thông", "Anh đào", "Liễu", "Chà là", "Dừa", "Đa", "Phong đường", "Ô liu", "Keo tán dù", "Bách xù"}


def plan():
    places, counted = json.loads((PLAN / "places-and-views.json").read_text())["places"], json.loads((PLAN / "days-of-every-weather.json").read_text())["places"]
    for p in places:
        found = counted[p["id"]]
        # Less than one day in five years is a slip of a report. None: the station does not tell.
        p["found"], sky = found, "clear" in found["days"] or "cloud" in found["days"]
        p["by"] = {k: found["days"].get(k, 0) for k, kind in KINDS.items() if kind[5] == "counted"}
        p["by"].update(midnightSun=found["midnightSun"], polarNight=found["polarNight"])
        p["by"] = {k: 0 if v < 0.2 else v for k, v in p["by"].items()}
        if not sky:
            p["by"].update({k: None for k in ("clear", "mixed", "cloud", "clearNight", "rainbow", "sunShower", "shimmer", "frost")})
        if set(found["days"]) <= {"wind", "gale"}:
            p["by"] = {k: v if k in ("wind", "midnightSun", "polarNight") else None for k, v in p["by"].items()}
        p["also"] = [k for k, kind in KINDS.items() if kind[5] == "*" or p["id"] in kind[5].split()]
    return places


STATE = {True: "Đang có", False: "Chưa làm"}


def kinds(book, n):
    places, loud = plan(), {w["id"]: ", ".join(w["sounds"]) for w in n["weathers"]}
    page = Page(book, "Kiểu thời tiết", [14, 20, 12, 40, 50, 10, 64, 18])
    page.note(f"{len(KINDS)} kiểu: {sum(bool(k[2]) for k in KINDS.values())} đang có trong app, {sum(not k[2] for k in KINDS.values())} chưa làm. Số ngày đếm từ báo cáo hằng giờ của NOAA, 2020–2024, ở {len(places)} nơi.")
    rows = []
    for kind, (group, name, app, looks, when, where) in KINDS.items():
        if where == "counted":
            most = sorted((p for p in places if p["by"][kind]), key=lambda p: -p["by"][kind])
            count, top = len(most), " · ".join(f"{p['name'].split(',')[0]} {p['by'][kind]:.0f}" if p["by"][kind] >= 1 else f"{p['name'].split(',')[0]} <1" for p in most[:4]) + " ngày/năm"
        else:
            most = [p for p in places if kind in p["also"]]
            count, top = len(most), ("Mọi nơi" if where == "*" else ", ".join(p["name"].split(",")[0] for p in most)) + " (không trạm nào ghi, theo trí nhớ)"
        rows.append([group, name, STATE[bool(app)], looks, when, count, top, loud.get(app)])
    page.sheet.freeze_panes = f"C{page.table('Kieu', ['Nhóm', 'Thời tiết', 'Trong app', 'Trông thế nào', 'Khi nào có', 'Số nơi có', 'Hay gặp nhất ở', 'Nghe thấy'], rows, wrap=(4, 5, 7))}"


def places(book, n):
    found, app = plan(), {r["id"]: r for r in n["regions"]}
    groups = {p["group"]: [q for q in found if q["group"] == p["group"]] for p in found}
    page = Page(book, "Khí hậu và nơi", [24, 9, 34, 12, 10, 24, 14, 11, 11, 10, 60, 24, 22])
    page.note(f"{len(groups)} nhóm khí hậu, mỗi nhóm nhiều nơi: {len(found)} nơi có thật, {sum(bool(p['built']) for p in found)} nơi đang có trong app. Mỗi nơi có nhiều góc nhìn (trang Góc nhìn).")
    page.note("Nhiệt độ và thời tiết đếm từ trạm gần nhất, 2020–2024. Trạm có thể thấp hơn hoặc ấm hơn cảnh thật. Mã Köppen, cây và góc nhìn ghi theo trí nhớ, sẽ tra lại trước khi vẽ.")
    page.note("Trong app, chà là chỉ mọc ở rìa Sahara, dừa chỉ ở Đà Nẵng, đa chỉ ở Hạ Long, phong chỉ ở Quebec, ô liu chỉ ở đảo Crete, keo chỉ ở chân núi Kilimanjaro, bách xù chỉ ở hẻm núi tây nam nước Mỹ, và ở đó không có loài khác. 5 loài còn lại mọc ở 5 nơi kia.")
    rows = []
    for p in found:
        r, seen = app.get(p["built"]), {k: v for k, v in p["by"].items() if v}
        usual = sorted((k for k in seen if k not in ("clear", "mixed", "cloud", "clearNight", "rainbow")), key=lambda k: -seen[k])[:6]
        rows.append([p["group"], p["koppen"], p["name"], STATE[bool(r)], len(p["views"]), p["tree"], "Có" if p["tree"] in DRAWN else "Chưa vẽ", p["found"]["coldest"], p["found"]["warmest"], len(seen) + len(p["also"]),
                     ", ".join(KINDS[k][1] for k in usual) if len(seen) > 3 else "Trạm chỉ ghi gió và nhiệt độ", "" if not r else "Premium" if r["premium"] else f"{r['trees']} cây trưởng thành" if r["trees"] else "Có từ đầu", p["stationName"].title()])
    page.sheet.freeze_panes = f"D{page.table('Noi', ['Nhóm khí hậu', 'Köppen', 'Nơi thật', 'Trong app', 'Góc nhìn', 'Cây của nơi', 'Đã vẽ cây chưa', 'Tháng lạnh nhất °C', 'Tháng nóng nhất °C', 'Kiểu thời tiết', 'Hay gặp, ngoài nắng và mây', 'Mở bằng', 'Trạm đo'], rows, {8: '0.0', 9: '0.0'}, wrap=(11,))}"


def views(book, n):
    found = plan()
    page = Page(book, "Góc nhìn", [24, 34, 46, 44])
    page.note(f"{sum(len(p['views']) for p in found)} góc nhìn của {len(found)} nơi. Cùng một nơi, đứng chỗ khác thì thành nền khác.")
    page.note(f"App bây giờ: {sum(bool(p['built']) for p in found)} nơi. Nơi nào cũng có đủ 4 góc, mỗi mảnh đất là một góc. Đất có từ trước vẫn giữ góc đầu. Đất ngẫu nhiên nên núi, bờ, cây cỏ của mỗi người khác nhau.")
    rows = [[p["group"], p["name"], view, "Đang có" if p["built"] and i < p.get("drawn", 1) else "Chưa làm"] for p in found for i, view in enumerate(p["views"])]
    page.sheet.freeze_panes = f"C{page.table('GocNhin', ['Nhóm khí hậu', 'Nơi thật', 'Góc nhìn', 'Trong app'], rows)}"


def matrix(book, n):
    found = plan()
    page = Page(book, "Nơi × thời tiết", [32, 20, *[10] * len(KINDS)])
    page.note("Một năm có bao nhiêu ngày gặp thời tiết đó ở nơi đó (một ngày có thể có nhiều kiểu). Đếm từ báo cáo hằng giờ của NOAA, 2020–2024.")
    page.note("Trống: không gặp. ?: trạm không ghi. có: có ở đó, nhưng không trạm nào đếm. Chữ nghiêng ở tên cột: app chưa làm. Trạm ở Việt Nam tính cả mây mỏng trên cao, nên số ngày Mây lớn hơn cảm giác thật.")
    rows = [[p["name"], p["group"], *[("có" if k in p["also"] else None) if kind[5] != "counted" else "?" if p["by"][k] is None else round(p["by"][k], 1) or None for k, kind in KINDS.items()]] for p in found]
    first = page.table("NoiThoiTiet", ["Nơi thật", "Nhóm khí hậu", *[kind[1] for kind in KINDS.values()]], rows, {i: "0" for i in range(3, 3 + len(KINDS))})
    for i, kind in enumerate(KINDS.values(), 3):
        if not kind[2]:
            page.sheet.cell(first - 1, i).font = Font(bold=True, italic=True)
    last = letter(2 + len(KINDS))
    page.sheet.conditional_formatting.add(f"C{first}:{last}{first + len(rows) - 1}", ColorScaleRule(start_type="num", start_value=0, start_color="FFFFFF", mid_type="num", mid_value=60, mid_color="CFE5D6", end_type="num", end_value=300, end_color="6FAE86"))
    page.sheet.freeze_panes = f"B{first}"


def calendar(book, n):
    found = plan()
    page = Page(book, "Nơi theo tháng", [32, 20, *[8] * 12, 10])
    page.note("Mỗi tháng có bao nhiêu ngày gặp thời tiết đó. Lọc theo nơi để biết tháng nào nên đi săn gì. Chỉ ghi kiểu gặp từ 1 ngày mỗi năm.")
    rows = []
    for p in found:
        for k, months in p["found"]["months"].items():
            if k in KINDS and (p["by"].get(k) or 0) >= 1:
                rows.append(lambda row, p=p, k=k, months=months: [p["name"], KINDS[k][1], *months, f"=SUM(C{row}:N{row})"])
    page.sheet.freeze_panes = f"C{page.table('NoiThang', ['Nơi thật', 'Thời tiết', *[f'Th {i}' for i in range(1, 13)], 'Cả năm'], rows, {i: '0.0' for i in range(3, 16)})}"


def colors(book, n):
    page = Page(book, "Loài và màu", [14, 26, 18, 12, 11, 16, 12, 9, 11])
    page.note(f"{len(n['colors'])} màu của {len(n['species'])} loài. Cơ hội: trong 100 hạt mới, bao nhiêu hạt là đúng loài và màu này, ở nơi loài đó mọc. Hạt bí ẩn chỉ cho màu bí ẩn. Premium chọn được loài, không chọn được màu.")
    page.row += 1
    premium = page.value("Hạt có màu Premium", n["premiumColorChance"], "0%")
    shares, minutes = {s["name"]: s["among"] for s in n["species"]}, {s["name"]: s["minutes"] for s in n["species"]}
    locked = {s["name"] for s in n["species"] if s["premium"]}  # Only Premium opens their home.
    rows = [[c["species"], c["color"], BEARS[c["bears"]], {"free": "Mọi người", "premium": "Premium", "mystery": "Hạt bí ẩn"}["premium" if c["kind"] == "free" and c["species"] in locked else c["kind"]], 1 / shares[c["species"]] / c["many"] if c["kind"] == "free" and c["species"] not in locked else 0,
             f"=(1-{premium})/{shares[c['species']]}/{c['many']}" if c["kind"] == "free" else f"={premium}/{shares[c['species']]}/{c['many']}" if c["kind"] == "premium" else 0, 1 / shares[c["species"]] if c["kind"] == "mystery" else 0, None, None, minutes[c["species"]]] for c in n["colors"]]
    first = page.table("Mau", ["Loài", "Màu", "Hoa, quả", "Ai có", "Cơ hội, Free", "Cơ hội, Premium", "Cơ hội, hạt bí ẩn", "Lá", "Hoa, quả", "Phút để lớn"], rows, {5: "0.0%", 6: "0.0%", 7: "0%"})
    page.sheet.cell(first - 1, 9).value = "Màu hoa, quả"
    for i, c in enumerate(n["colors"]):
        for column, color in ((8, c["leaf"]), (9, c["fruit"])):
            page.sheet.cell(first + i, column).fill = PatternFill("solid", fgColor=color)
    page.sheet.freeze_panes = f"C{first}"


def ages(book, n):
    page = Page(book, "Giai đoạn lớn", [18, 12, *[13] * len(n["species"]), 44])
    page.note("Phút tập trung cần có để cây tới giai đoạn đó.")
    shows = {"Cây non": "Hiện màu lá", "Ra nhánh": "Hiện dáng hiếm", "Sum suê": "Hiện điều kỳ diệu", "Trưởng thành": "Thành thẻ. Phút thừa chuyển sang hạt sau"}
    page.table("TuoiCay", ["Giai đoạn", "Từ", *[s["name"] for s in n["species"]], "Lúc này"],
               [lambda row, stage=stage: [stage["name"], stage["from"], *[f"=ROUNDUP($B{row}*{s['minutes']},0)" for s in n["species"]], shows.get(stage["name"])] for stage in n["stages"]], {2: "0%"})


def trees(book, n):
    page = Page(book, "Cây hiếm", [26, 14, 14, 16, 16, 58])
    page.note("Bản Free: 0% dáng hiếm, 0% điều kỳ diệu, 0% màu Premium. Các cột dưới là của bản Premium.")
    page.row += 1
    form = page.value("Hạt có dáng hiếm", n["formChance"], "0%")
    color = page.value("Hạt có màu Premium", n["premiumColorChance"], "0%")
    page.value("Cây thường có điều kỳ diệu", n["wonderChance"], "0%")
    start, many = page.row + 3, len(n["forms"])
    weights, kinds = f"$C${start}:$C${start + many - 1}", f"$B${start}:$B${start + many - 1}"
    page.table("Dang", ["Dáng", "Bậc", "Trọng số", "Hạt thường", "Hạt bí ẩn", "Trông thế nào"],
               [lambda row, f=f: [f["name"], RARITY[f["rarity"]][0], f["weight"], f"={form}*C{row}/SUM({weights})", f'=IF(B{row}="Hiếm",0,C{row}/(SUM({weights})-SUMIF({kinds},"Hiếm",{weights})))', f["looks"]] for f in n["forms"]], {4: "0.0%", 5: "0.0%"}, title="Dáng hiếm")
    page.table("KyDieu", ["Điều kỳ diệu", "Trọng số", "Hạt thường", "Hạt bí ẩn", "Cho bản", "Trông thế nào"], [[w["name"], w["weight"], round(n["wondersPremium"][w["id"]], 3), round(n["wondersMystery"][w["id"]], 3), "Premium", w["looks"]] for w in n["wonders"]], {3: "0.0%", 4: "0.0%"}, title="Điều kỳ diệu (đếm từ 300.000 hạt, một cây có thể có nhiều)")
    page.table("BacCay", ["Bậc của cây", "Hạt thường", "Hạt bí ẩn"], [[{"none": "Không hiếm"}.get(k) or RARITY[k][0], round(n["rarityPremium"][k], 3), round(n["rarityMystery"][k], 3)] for k in ("none", "Rare", "Epic", "Mythic")], {2: "0.0%", 3: "0.0%"}, title="Cộng lại (đếm từ 300.000 hạt)")
    page.table("Loai", ["Loài", "Phút để lớn", "Cơ hội", "Mọc ở", "Trông thế nào"], [[s["name"], s["minutes"], 1 / s["among"], {"palm": "Rìa Sahara", "coconut": "Đà Nẵng", "banyan": "Vịnh Hạ Long (Premium)", "maple": "Quebec", "olive": "Đảo Crete", "acacia": "Chân núi Kilimanjaro (Premium)", "juniper": "Hẻm núi tây nam nước Mỹ (Premium)"}.get(s["id"], "5 nơi kia"), s["looks"]] for s in n["species"]], {2: "0", 3: "0%"}, title="Loài cây (Premium chọn được)")


def rules(book, n):
    r, prices = n["rules"], n["prices"]
    page = Page(book, "Luật", [34, 26, 70])
    page.table("Luat", ["Việc", "Số", "Nghĩa là"], [
        ["Độ dài phiên", " · ".join(map(str, r["focusChoices"])) + " phút", "Mặc định 30. Mỗi phút cho 4 XP, tới giới hạn của ngày"],
        ["Rời app", f"{r['strictLimitMs'] // 1000} giây", "Quá thời gian này thì cây héo một lần"],
        ["Đổi ý khi bỏ cuộc", f"{r['holdLimitMs'] // 1000} giây", "Tính chung cho cả phiên"],
        ["Hủy khi vừa bắt đầu", f"{r['cancelMs'] // 1000} giây đầu", "Không mất gì"],
        ["Số lần héo thì chết", r["witherLimit"], "Đếm theo từng cây"],
        ["Số phiên để xóa một lần héo", r["healSessions"], "Liên tiếp, không héo lần nào ở giữa"],
        ["Cây chết thì trừ", "0,1 WIS", "Tối đa một lần mỗi ngày"],
        ["Giọt sương", "1 giọt mỗi phút cây lớn", "Để mua vùng đất"],
        ["Giá vùng đất", " · ".join(map(str, prices)), "Giọt sương, từ lần mua thứ 1 tới thứ 8. Từ đó giữ nguyên"],
        ["Thẻ", "1 mã cho mỗi cây", "Mã giữ nguyên khi tặng. Chữ ký đổi sang tên người nhận"],
    ], wrap=(3,))


def birds(book, n):
    page = Page(book, "Chim ghé", [18, 12, 12, 62])
    page.note("Sau mỗi lượt ghé, 9–25 giây nữa mới có lượt sau. Không lặp lại cùng loài hay cùng kiểu hai lần liền. Chưa có tổ thì 55% lượt ban ngày là làm tổ.")
    page.table("KieuGhe", ["Kiểu ghé", "Ban ngày", "Ban đêm", "Nó làm gì"], [[*STORY[k][:1], round(n["storiesDay"].get(k, 0), 2), round(n["storiesNight"].get(k, 0), 2), STORY[k][1]] for k in STORY], {2: "0%", 3: "0%"}, title="Khi vườn chưa có tổ (đếm từ 100.000 lượt)")


def index(book, _):
    page = Page(book, "Mục lục", [24, 62, 34, 34, 34])
    page.note("Số liệu đọc thẳng từ code của app. App không đọc file này: muốn đổi luật thì sửa code, rồi xuất lại sheet.")
    first = page.table("MucLuc", ["Trang", "Có gì", "Luật (docs)", "Màn hình (Figcraft)", "Code"], [[name, has, part, screens, code] for name, (has, _, part, screens, code) in PAGES.items()], wrap=(2, 3, 4))
    for row, (_, anchor, part, screens, code) in enumerate(PAGES.values(), first):
        page.link(row, 3, part, f"{DOCS}#{anchor}")
        page.link(row, 4, screens, DESIGN)
        page.link(row, 5, code, REPO + code)


if __name__ == "__main__":
    asked = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    asked.add_argument("out")
    out = asked.parse_args().out
    numbers = json.loads(subprocess.run(["node", Path(__file__).with_name("read-the-numbers-from-the-app.mjs")], capture_output=True, check=True, text=True).stdout)
    book = Workbook()
    book.remove(book.active)
    for part in (index, places, views, kinds, matrix, calendar, hunt, weather, colors, trees, ages, rules, birds):
        part(book, numbers)
    book.save(out)
