// 外部連携の切り替え（mock / live を1か所で管理）。
// すべて false の間は外部へ一切送信しない。true にするのはオーナー承認後（有償API・商品データ契約が必要）。
export const CONFIG = Object.freeze({
  appVersion: '0.1.0-mvp',
  remoteAdvisor: false, // 生成AIの美容秘書（/api/advisor）— フェーズ2
  imageRecognition: false, // 画像からのコスメ候補抽出（/api/recognize）— フェーズ2
  productCatalog: 'none', // 'none' | 'licensed'（許諾済み商品データ）— フェーズ2以降
  salonCatalog: 'none', // 'none' | 'partner' — フェーズ4
  billing: 'none', // 'none' | 'stripe-test' | 'storekit-sandbox' — フェーズ3
});
