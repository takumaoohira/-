# src.html ＋ world.js ＋ game.js ＋ 素材 → ../index.html を1ファイルにまとめる
#   python3 build.py              … 今の index.html に入っている素材を使い回す（コードだけ直したとき）
#   python3 build.py assets.html  … assets/pack.py で作り直した素材を使う
import pathlib,sys
d=pathlib.Path(__file__).resolve().parent;out=d.parent/'index.html';A,B='<!--素材ここから-->','<!--素材ここまで-->'
if len(sys.argv)>1:a=pathlib.Path(sys.argv[1]).read_text()
else:a=out.read_text().split(A,1)[1].split(B,1)[0]
s=(d/'src.html').read_text().replace('<!--ASSETS-->',A+a+B).replace('/*GAME*/',(d/'world.js').read_text()+(d/'game.js').read_text())
out.write_text(s);print(round(len(s)/1e6,2),'MB')
