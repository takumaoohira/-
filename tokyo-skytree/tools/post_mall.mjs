// build_mall_assets.mjs の仕上げ：共用部の床に使う明るいテラゾーを作る（元画像は Poly Haven terrazzo_tiles、CC0）。
// 使い方：node post_mall.mjs <terrazzo_tiles_Diffuse.jpg> <出力フォルダ data/mall>（sharp が必要）
// poster0〜3.webp は、このゲームの画面（384×580）を撮って書き出したもの。
import sharp from 'sharp';
const [, , IN, OUT] = process.argv;
await sharp(IN).resize(1024, 1024).modulate({ saturation: 0.22 }).linear(1.55, 18).webp({ quality: 82 }).toFile(`${OUT}/t_terrazzo_light_c.webp`);
