/* =========================================================
 * config.js … 環境ごとに変わる値はこのファイルだけで管理します
 * APIキーなどの秘密の値は、ここには絶対に書かないこと（GAS側で管理）
 * ======================================================= */
(function () {
  'use strict';

  // 使う環境を選ぶ： 'production' または 'staging'
  // 'auto' にすると、localhost で開いたときだけ staging になります
  var ENV = 'auto';

  var ENVIRONMENTS = {
    production: {
      GAS_URL: 'https://script.google.com/macros/s/AKfycbxzU4v4zR7InXYURgPRTlqkgQf_uTU-m1l2W3aG0vCvA_lKrmNo5rC08JCuuYSjtuGBvw/exec'
    },
    staging: {
      GAS_URL: 'https://script.google.com/macros/s/AKfycbxzU4v4zR7InXYURgPRTlqkgQf_uTU-m1l2W3aG0vCvA_lKrmNo5rC08JCuuYSjtuGBvw/exec'
    }
  };

  var host = location.hostname;
  var isLocal = host === 'localhost' || host === '127.0.0.1' || host === '';
  var name = ENV === 'auto' ? (isLocal ? 'staging' : 'production') : ENV;

  window.APP_CONFIG = Object.freeze({
    APP_NAME: '住まいとくらし みとおし帳',
    VERSION: 'v1.0.0',
    ENV: name,
    GAS_URL: ENVIRONMENTS[name].GAS_URL,
    // 写真を送る前に縮小する長辺（px）と画質
    IMAGE_MAX_EDGE: 1800,
    IMAGE_QUALITY: 0.85
  });
})();
