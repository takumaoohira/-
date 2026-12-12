"""スライド用のオリジナル・イラスト（SVG）。

線（ink）＋面（accent / soft / mist / sand）のフラットな線画で統一。色は CSS 変数で指定するので、
ブランド色を変えればイラストも追従する。viewBox は 0 0 200 200。

ICONS のキーをスライドの "icon" に指定する。指定がなければ pick() が本文のキーワードから選ぶ。
"""
from __future__ import annotations

# 共通スタイル：線は ink、太さ 6、角丸
_S = 'fill="none" stroke="var(--ink)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"'
_F = 'stroke="var(--ink)" stroke-width="6" stroke-linejoin="round"'


def _steam(x: int, y: int, h: int = 34) -> str:
    return (f'<path {_S} d="M{x} {y} c-8 -{h//4} 8 -{h//2} 0 -{h*3//4} c-5 -{h//8} 0 -{h//4} 0 -{h//4}" opacity=".7"/>')


ICONS: dict[str, str] = {
    # 表紙用：夜のサウナ小屋（月・星・木）
    "scene": f'''<path d="M52 18 a22 22 0 1 0 22 30 a17 17 0 1 1 -22 -30 z" fill="var(--soft)" {_F}/>
      <path {_S} d="M176 50 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 z" fill="var(--accent)"/>
      <circle cx="104" cy="30" r="3.5" fill="var(--ink)"/><circle cx="182" cy="96" r="3" fill="var(--ink)"/>
      <path d="M18 172 l22 -66 22 66 z" fill="var(--mist)" {_F}/><path {_S} d="M40 172 v12"/>
      <path d="M58 112 L112 72 L166 112 Z" fill="var(--accent)" {_F}/>
      <rect x="70" y="112" width="84" height="62" fill="var(--sand)" {_F}/>
      <path {_S} d="M70 132h84M70 152h84" opacity=".4"/>
      <rect x="100" y="132" width="24" height="42" rx="3" fill="var(--ink)" {_F}/>
      <rect x="132" y="122" width="14" height="14" rx="2" fill="var(--soft)" {_F}/>
      <path {_S} d="M140 92 v-20 h12 v30"/>{_steam(146, 64, 26)}
      <path {_S} d="M8 184 h184"/>''',
    # サウナ小屋
    "sauna": f'''<path d="M30 92 L100 40 L170 92 Z" fill="var(--accent)" {_F}/>
      <rect x="44" y="92" width="112" height="76" fill="var(--sand)" {_F}/>
      <path {_S} d="M44 112h112M44 132h112M44 152h112" opacity=".45"/>
      <rect x="86" y="118" width="30" height="50" rx="4" fill="var(--bg)" {_F}/>
      <circle cx="109" cy="144" r="3" fill="var(--ink)"/>
      <rect x="128" y="102" width="18" height="18" rx="3" fill="var(--mist)" {_F}/>
      <path {_S} d="M138 58 v-22 h14 v34"/>{_steam(146, 30, 30)}''',
    # サウナストーブ（石＋蒸気）
    "stove": f'''<rect x="52" y="96" width="96" height="72" rx="8" fill="var(--ink)" {_F}/>
      <path {_S} d="M66 120h68M66 138h68" stroke="var(--bg)" opacity=".5"/>
      <ellipse cx="78" cy="90" rx="18" ry="12" fill="var(--sand)" {_F}/>
      <ellipse cx="112" cy="86" rx="20" ry="14" fill="var(--soft)" {_F}/>
      <ellipse cx="134" cy="94" rx="14" ry="10" fill="var(--sand)" {_F}/>
      {_steam(84, 64)}{_steam(108, 58, 40)}{_steam(132, 66)}''',
    # 温度計
    "thermo": f'''<rect x="86" y="30" width="28" height="112" rx="14" fill="var(--bg)" {_F}/>
      <circle cx="100" cy="150" r="24" fill="var(--accent)" {_F}/>
      <rect x="94" y="78" width="12" height="70" rx="6" fill="var(--accent)"/>
      <path {_S} d="M120 52h14M120 72h10M120 92h14M120 112h10"/>''',
    # 水風呂（浴槽＋波）
    "cold": f'''<path d="M30 96 h140 v28 a44 44 0 0 1 -44 44 h-52 a44 44 0 0 1 -44 -44 z" fill="var(--mist)" {_F}/>
      <path {_S} d="M46 118 q12 -10 24 0 t24 0 t24 0 t24 0 t12 0" stroke="var(--bg)"/>
      <path {_S} d="M58 168 l-6 14 M142 168 l6 14"/>
      <path {_S} d="M70 76 l6 -10 6 10 M100 64 l6 -10 6 10 M130 76 l6 -10 6 10" opacity=".7"/>''',
    # 外気浴チェア
    "chair": f'''<path d="M40 150 L76 86 L150 86 L160 104 L92 104 L64 150 Z" fill="var(--accent)" {_F}/>
      <path {_S} d="M50 150 v18 M148 104 v64 M64 150 h84"/>
      <circle cx="150" cy="44" r="16" fill="var(--sand)" {_F}/>
      <path {_S} d="M150 18v-6M176 44h6M118 44h-6M168 26l4 -4M132 26l-4 -4"/>
      <path {_S} d="M26 66 q16 -8 30 0 M30 80 q12 -6 24 0" opacity=".6"/>''',
    # タオル
    "towel": f'''<rect x="40" y="58" width="120" height="98" rx="10" fill="var(--soft)" {_F}/>
      <path {_S} d="M40 80h120M40 134h120"/>
      <path {_S} d="M58 156 v12 M74 156 v12 M90 156 v12 M110 156 v12 M126 156 v12 M142 156 v12" opacity=".6"/>
      <path d="M40 58 q60 -30 120 0" fill="none" {_F}/>''',
    # サウナハット
    "hat": f'''<path d="M58 120 q-4 -66 42 -70 q46 4 42 70 z" fill="var(--sand)" {_F}/>
      <path d="M30 124 q70 -22 140 0 q-70 30 -140 0 z" fill="var(--accent)" {_F}/>
      <path {_S} d="M74 96 q26 -12 52 0" opacity=".5"/>
      <path {_S} d="M100 50 v-12"/>''',
    # 桶とひしゃく
    "bucket": f'''<path d="M52 92 h96 l-10 70 h-76 z" fill="var(--sand)" {_F}/>
      <path {_S} d="M56 116h88M60 140h80" opacity=".5"/>
      <path {_S} d="M110 92 L156 40"/>
      <ellipse cx="160" cy="34" rx="16" ry="10" fill="var(--accent)" {_F} transform="rotate(-40 160 34)"/>
      <path d="M60 92 q40 -12 80 0" fill="var(--mist)" {_F}/>''',
    # 水（ボトル）
    "water": f'''<rect x="72" y="62" width="56" height="108" rx="14" fill="var(--mist)" {_F}/>
      <rect x="84" y="36" width="32" height="26" rx="6" fill="var(--ink)" {_F}/>
      <path {_S} d="M72 100 q28 -10 56 0" stroke="var(--bg)"/>
      <path d="M150 74 q12 18 0 26 q-12 -8 0 -26 z" fill="var(--mist)" {_F}/>''',
    # 時計
    "clock": f'''<circle cx="100" cy="104" r="62" fill="var(--sand)" {_F}/>
      <circle cx="100" cy="104" r="48" fill="var(--bg)" {_F}/>
      <path {_S} d="M100 104 V74 M100 104 L122 116"/>
      <circle cx="100" cy="104" r="5" fill="var(--accent)"/>
      <path {_S} d="M64 44 l-14 -10 M136 44 l14 -10"/>''',
    # 料金（コイン）
    "yen": f'''<circle cx="88" cy="110" r="52" fill="var(--sand)" {_F}/>
      <path {_S} d="M70 86 l18 22 18 -22 M88 108 v32 M72 116 h32 M72 128 h32"/>
      <ellipse cx="150" cy="150" rx="30" ry="12" fill="var(--accent)" {_F}/>
      <ellipse cx="150" cy="134" rx="30" ry="12" fill="var(--accent)" {_F}/>
      <ellipse cx="150" cy="118" rx="30" ry="12" fill="var(--soft)" {_F}/>''',
    # 休憩（リクライニング）
    "rest": f'''<path d="M30 132 h110 l24 -44" fill="none" {_F}/>
      <path d="M30 112 h100 l26 -40 l16 8 l-30 52 h-112 z" fill="var(--soft)" {_F}/>
      <path {_S} d="M44 132 v26 M150 132 v26"/>
      <text x="56" y="70" font-family="Cormorant Garamond, serif" font-style="italic" font-size="44" fill="var(--ink)">z</text>
      <text x="84" y="48" font-family="Cormorant Garamond, serif" font-style="italic" font-size="32" fill="var(--ink)">z</text>''',
    # 食事（どんぶり）
    "food": f'''<path d="M34 98 h132 a66 66 0 0 1 -132 0 z" fill="var(--accent)" {_F}/>
      <path {_S} d="M76 164 h48"/>
      <path {_S} d="M120 40 L84 92 M138 46 L98 94"/>
      {_steam(62, 84, 30)}''',
    # 本とWi-Fi
    "book": f'''<path d="M30 70 q36 -12 70 6 v86 q-34 -18 -70 -6 z" fill="var(--sand)" {_F}/>
      <path d="M170 70 q-36 -12 -70 6 v86 q34 -18 70 -6 z" fill="var(--bg)" {_F}/>
      <path {_S} d="M46 96 q22 -6 40 4 M46 116 q22 -6 40 4 M114 100 q18 -10 40 -4" opacity=".5"/>
      <path {_S} d="M138 40 q14 -12 28 0 M144 48 q8 -6 16 0" stroke="var(--accent)"/>''',
    # 電車（アクセス）
    "train": f'''<rect x="52" y="40" width="96" height="110" rx="20" fill="var(--mist)" {_F}/>
      <rect x="66" y="58" width="68" height="40" rx="6" fill="var(--bg)" {_F}/>
      <circle cx="76" cy="124" r="7" fill="var(--accent)"/><circle cx="124" cy="124" r="7" fill="var(--accent)"/>
      <path {_S} d="M70 150 l-14 22 M130 150 l14 22 M50 172 h100"/>''',
    # 月（夜サウナ）
    "moon": f'''<path d="M130 40 a62 62 0 1 0 30 102 a50 50 0 1 1 -30 -102 z" fill="var(--sand)" {_F}/>
      <path {_S} d="M50 54 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4 z" fill="var(--accent)"/>
      <circle cx="160" cy="62" r="4" fill="var(--ink)"/><circle cx="56" cy="150" r="4" fill="var(--ink)"/>''',
    # 雪（冬）
    "snow": f'''<circle cx="100" cy="100" r="66" fill="var(--mist)" {_F}/>
      <path {_S} d="M100 58 v84 M64 79 l72 42 M64 121 l72 -42" stroke="var(--bg)"/>
      <path {_S} d="M90 64 l10 10 10 -10 M90 136 l10 -10 10 10" stroke="var(--bg)"/>''',
    # チェックリスト
    "check": f'''<rect x="48" y="36" width="104" height="132" rx="10" fill="var(--bg)" {_F}/>
      <rect x="78" y="26" width="44" height="20" rx="6" fill="var(--accent)" {_F}/>
      <path {_S} d="M66 76 l8 8 14 -16 M66 108 l8 8 14 -16 M66 140 l8 8 14 -16" stroke="var(--accent)"/>
      <path {_S} d="M100 80h34 M100 112h34 M100 144h24"/>''',
    # 持ち物（トート）
    "bag": f'''<path d="M44 78 h112 l-8 90 h-96 z" fill="var(--accent)" {_F}/>
      <path {_S} d="M74 78 q0 -40 26 -40 q26 0 26 40"/>
      <rect x="62" y="56" width="22" height="30" rx="4" fill="var(--mist)" {_F} transform="rotate(-12 73 71)"/>
      <rect x="112" y="58" width="30" height="26" rx="6" fill="var(--soft)" {_F}/>''',
    # スマホ（公式で確認）
    "phone": f'''<rect x="62" y="28" width="76" height="144" rx="14" fill="var(--ink)" {_F}/>
      <rect x="72" y="46" width="56" height="102" rx="4" fill="var(--bg)"/>
      <path {_S} d="M82 66h36 M82 84h28 M82 102h36"/>
      <rect x="82" y="116" width="36" height="18" rx="4" fill="var(--accent)"/>
      <circle cx="100" cy="160" r="4" fill="var(--bg)"/>''',
    # カレンダー（休日・曜日）
    "calendar": f'''<rect x="36" y="48" width="128" height="116" rx="12" fill="var(--bg)" {_F}/>
      <path d="M36 60 a12 12 0 0 1 12 -12 h104 a12 12 0 0 1 12 12 v22 h-128 z" fill="var(--accent)" {_F}/>
      <path {_S} d="M70 36 v24 M130 36 v24"/>
      <circle cx="68" cy="110" r="7" fill="var(--ink)"/><circle cx="100" cy="110" r="7" fill="var(--ink)"/>
      <circle cx="132" cy="110" r="13" fill="var(--soft)" {_F}/>
      <circle cx="68" cy="140" r="7" fill="var(--ink)"/><circle cx="100" cy="140" r="7" fill="var(--ink)"/>''',
    # 3ステップ（温冷交互：サウナ→水風呂→休憩）
    "cycle": f'''<circle cx="100" cy="100" r="64" fill="none" {_S} stroke-dasharray="14 14"/>
      <circle cx="100" cy="40" r="22" fill="var(--accent)" {_F}/>
      <circle cx="152" cy="130" r="22" fill="var(--mist)" {_F}/>
      <circle cx="48" cy="130" r="22" fill="var(--sand)" {_F}/>
      <path {_S} d="M148 74 l10 4 -2 -11"/>''',
    # 朝（太陽）
    "sun": f'''<circle cx="100" cy="112" r="40" fill="var(--accent)" {_F}/>
      <path {_S} d="M100 50 v-16 M142 70 l12 -12 M58 70 l-12 -12 M160 112 h16 M40 112 h-16"/>
      <path d="M20 152 h160" {_S}/><path d="M56 170 h88" {_S} opacity=".5"/>''',
    # 会話・あるある
    "chat": f'''<path d="M30 52 h96 a14 14 0 0 1 14 14 v42 a14 14 0 0 1 -14 14 h-56 l-24 20 v-20 h-16 a14 14 0 0 1 -14 -14 v-42 a14 14 0 0 1 14 -14 z" fill="var(--sand)" {_F}/>
      <path d="M112 106 h58 a12 12 0 0 1 12 12 v32 a12 12 0 0 1 -12 12 h-8 v16 l-18 -16 h-32 a12 12 0 0 1 -12 -12 v-32 a12 12 0 0 1 12 -12 z" fill="var(--accent)" {_F}/>
      <circle cx="58" cy="88" r="5" fill="var(--ink)"/><circle cx="78" cy="88" r="5" fill="var(--ink)"/><circle cx="98" cy="88" r="5" fill="var(--ink)"/>''',
    # シャワー
    "shower": f'''<path {_S} d="M60 180 V60 a30 30 0 0 1 60 0 v6"/>
      <path d="M96 66 h48 l-8 22 h-32 z" fill="var(--accent)" {_F}/>
      <path {_S} d="M106 104 l-6 16 M120 104 v18 M134 104 l6 16 M110 136 l-4 14 M130 136 l4 14" stroke="var(--mist)" stroke-width="7"/>''',
    # ヘアゴム
    "hairtie": f'''<circle cx="100" cy="104" r="56" fill="var(--soft)" {_F}/>
      <circle cx="100" cy="104" r="26" fill="var(--bg)" {_F}/>
      <path {_S} d="M58 78 q8 6 4 14 M142 78 q-8 6 -4 14 M58 130 q8 -6 4 -14 M142 130 q-8 -6 -4 -14 M100 48 v12 M100 148 v12" opacity=".55"/>''',
    # 保湿（ボトル）
    "skincare": f'''<rect x="60" y="78" width="60" height="92" rx="14" fill="var(--sand)" {_F}/>
      <path {_S} d="M76 78 v-20 h28 v20 M90 58 v-14 h24"/>
      <rect x="128" y="108" width="42" height="62" rx="10" fill="var(--soft)" {_F}/>
      <rect x="136" y="94" width="26" height="14" rx="4" fill="var(--ink)" {_F}/>
      <path {_S} d="M72 116 h36" opacity=".5"/>''',
    # 着替え（シャツ）
    "shirt": f'''<path d="M70 40 l-40 26 14 30 16 -8 v78 h80 v-78 l16 8 14 -30 -40 -26 q-30 20 -60 0 z" fill="var(--mist)" {_F}/>
      <path {_S} d="M84 52 q16 10 32 0" />''',
    # 注意
    "caution": f'''<path d="M100 34 L172 160 H28 Z" fill="var(--soft)" {_F}/>
      <path {_S} d="M100 82 v40"/><circle cx="100" cy="140" r="6" fill="var(--ink)"/>''',
}

# 本文キーワード → イラスト（上から順に最初に当たったもの）
_KEYWORDS: list[tuple[str, tuple[str, ...]]] = [
    ("shower", ("シャワー",)),
    ("cold", ("水風呂", "冷水")),
    ("chair", ("外気浴", "ととの", "整い")),
    ("rest", ("休憩", "仮眠", "リクライニング", "横にな")),
    ("thermo", ("温度", "℃", "度の")),
    ("water", ("水分", "水を", "ドリンク", "水筒")),
    ("hat", ("ハット", "帽子")),
    ("towel", ("タオル",)),
    ("bag", ("持ち物", "揃え", "グッズ", "バッグ")),
    ("food", ("食事", "サウナ飯", "ご飯", "ごはん")),
    ("yen", ("料金", "円", "予算", "値段")),
    ("clock", ("時間", "分", "混む", "混雑")),
    ("train", ("駅", "アクセス", "帰り道", "電車")),
    ("book", ("Wi-Fi", "作業", "読書", "漫画")),
    ("calendar", ("休日", "曜日", "週末", "平日")),
    ("snow", ("冬", "寒", "雪")),
    ("sun", ("朝", "モーニング")),
    ("moon", ("夜", "仕事帰り", "夕方")),
    ("check", ("チェック", "確認", "ポイント")),
    ("bucket", ("かけ湯", "体を洗", "汗を流")),
    ("stove", ("サウナ室", "ロウリュ", "熱")),
    ("chat", ("あるある", "なりがち", "頭の中")),
    ("caution", ("注意", "控え", "無理")),
    ("phone", ("公式", "サイト")),
]


def pick(*texts: str, fallback: str = "sauna") -> str:
    """タイトル → 本文の順にキーワードを探してイラストを決める。"""
    for text in texts:
        for key, words in _KEYWORDS:
            if any(w in (text or "") for w in words):
                return key
    return fallback


def svg(key: str, cls: str = "ill") -> str:
    body = ICONS.get(key) or ICONS["sauna"]
    return f'<svg class="{cls}" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">{body}</svg>'
