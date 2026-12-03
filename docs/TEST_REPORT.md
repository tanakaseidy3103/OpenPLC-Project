# テストレポート

- 実施日：2026-12-03
- 対象：`main` ブランチの作業ツリー（コミット前の変更を含む）
- 凡例：**PASS**＝実行して合格 ／ **FAIL**＝実行して不合格 ／ **BLOCKED**＝実行できなかった（理由を記載） ／ **NOT IMPLEMENTED**＝機能が未実装

## 1. 実行環境

| 項目 | 内容 |
|---|---|
| OS | Windows 11 Home 10.0.26300 |
| Python | 3.11.18（`backend/.venv`） |
| Node.js / npm | v26.13.0 / 11.20.0 |
| Docker | 29.9.2。OpenPLC Runtime：`ghcr.io/autonomy-logic/openplc-runtime:latest`（**v4.4.0** と表示） |
| ブラウザ | Microsoft Edge（Playwright 1.49.1 から実行） |

## 2. 結果の一覧

### 2.1 バックエンド

| ID | テスト | 結果 | 補足 |
|---|---|---|---|
| B-01 | pytest：API・モック Runtime・エラー処理（36 件） | PASS | `backend/tests/test_api.py`, `test_openplc_adapter.py`。実行は後述の実行制限より前。 |
| B-02 | pytest 統合：実 Runtime v4.4.0 に対する接続・認証・状態・開始・停止・送信（6 件中 5 件が実機、1 件は閉じたポートへの接続） | PASS | 実機 `https://127.0.0.1:18443`。TLS は Runtime の自己署名証明書を `OPENPLC_CA_FILE` で検証。 |
| B-03 | 認証失敗（誤ったパスワード）が `OpenPlcAuthError` になる | PASS | 実機（B-02 に含む）と、モックの両方で確認。 |
| B-04 | Runtime 到達不能（接続拒否・タイムアウト）で 503 | PASS | モック（`test_connection_refused_is_unavailable`, `test_timeout_is_unavailable`, `test_start_when_runtime_unavailable_returns_503`）。 |
| B-05 | 生の `main.st` を ZIP で送信してコンパイル | FAIL（想定どおりの制限） | 送信は受理された（`CompilationStatus: COMPILING`）が、コンパイルは `FAILED`。ログ：`Missing required source files: core/generated/generated.hpp`。Runtime は OpenPLC Editor が生成した C++ を必要とします。 |
| B-06 | 開始（プログラム未ロード） | PASS（応答のみ） | `START:OK` を受信。状態は `STATUS:EMPTY` のまま。RUNNING にはなりません。 |
| B-07 | 停止（プログラム未ロード） | PASS（拒否の確認） | `STOP:ERROR` を受信し、アダプタは拒否として扱う。プログラムがある状態での停止は未確認。 |
| B-08 | 認証なしのリクエスト | PASS | `401 {"msg":"Missing Authorization Header"}`（実機で確認）。 |
| B-09 | OpenPLC モードで RFID・通過・非常停止の模擬を拒否（409） | PASS | `test_openplc_mode_never_simulates_inputs`。`openplc` でのフォールバックなし。 |
| B-10 | シミュレーションで `/api/runtime` が「対象外」を返す | PASS | `test_simulation_runtime_routes_are_not_applicable` |
| B-11 | 設定 API が秘密情報を返さない | PASS | `test_config_never_exposes_secrets` |
| B-12 | 実 Runtime へのアップロードの上限（10 MB）、拒否（415） | PASS | モックで確認。 |
| B-13 | 再実行：pytest の最終実行 | BLOCKED | 後述 §3 の実行制限。ブロック前の実行結果（B-01, B-02）を採用。 |

### 2.2 制御ロジック（Python エンジンと共有シナリオ）

| ID | テスト | 結果 |
|---|---|---|
| P-01 | `rules/test_turnstile.py`：単体テスト 13 件（起動直後の施錠、解錠と保持、非常停止、通過、タイムアウト、繰り返しカード、非常停止の優先、タイムアウト中の非常停止） | PASS |
| P-02 | `rules/test_scenarios.py`：`plc/scenarios/catraca.json` の 8 シナリオ（20 ms 周期） | PASS |
| P-03 | 要件 1〜8 の対応表（[PLC_LOGIC.md](PLC_LOGIC.md)） | PASS（Python 版で検証） |
| P-04 | ST のコンパイル（OpenPLC Editor / `openplc-cli`） | BLOCKED：`openplc-cli` が環境になく、導入されていません（前回記録の 2026-10-30 の結果は、この環境では再現できません）。 |
| P-05 | ST の実行（OpenPLC Simulator でのデバッグ・強制） | BLOCKED：P-04 と同じ理由。手動手順は [validacao-openplc.md](validacao-openplc.md)。 |
| P-06 | OpenPLC Runtime 上で ST を実行 | BLOCKED：Runtime 用の C++ 生成物が必要で、この環境では生成できません（B-05）。 |
| P-07 | Runtime 上の変数の監視・強制 | NOT IMPLEMENTED：REST API に変数の読み書きがありません。 |

> 注：ST ファイルは変更していません。Python 版の変更は、テストの追加（境界条件 5 件、シナリオ 3 件）のみです。

### 2.3 フロントエンド

| ID | テスト | 結果 |
|---|---|---|
| F-01 | 型検査（`tsc -b`、`noUnusedLocals` などを含む） | PASS |
| F-02 | 単体テスト（Vitest：7 件、言語切り替えを含む） | PASS |
| F-03 | 本番ビルド（`vite build`） | PASS |
| F-04 | Lint | NOT IMPLEMENTED：ESLint は導入していません。上の型検査が未使用変数などを検出します。 |
| F-05 | ブラウザのコンソールエラー（全画面を操作した後） | PASS（最終実行で 0 件）。初回は `favicon.ico` の 404 が 1 件あり、`<link rel="icon">` を追加して解消しました（FAIL → 修正）。 |

### 2.4 結合（ブラウザ・API）

| ID | テスト | 結果 | 補足 |
|---|---|---|---|
| I-01 | バックエンド（シミュレーション）と Vite を起動し、プロキシ経由で API に届く | PASS | `5173 → 8100` の `/api/health`、`/api/runtime`、`/api/config`。 |
| I-02 | カードをかざす（許可）→ 解錠 → 5 秒で自動施錠 | PASS（画面確認） | スクリーンショット 04・05。自動施錠の時間そのものは、B-01 の単体テストで確認。 |
| I-03 | 通過センサーで即施錠 | PASS（画面確認） | スクリーンショット 06。 |
| I-04 | 非常停止で施錠し、カードを当てても解錠しない | PASS（画面確認と単体テスト） | スクリーンショット 07。単体テスト：`test_emergency_keeps_gate_locked`。 |
| I-05 | ダッシュボードの全ボタン操作（カード・通過・非常停止の ON/OFF） | PASS | スクリプトで実行。ボタンの押下結果は画面で確認（自動アサーションは未実装）。 |
| I-06 | Runtime 未接続時の表示と挙動（ダッシュボード） | BLOCKED | `openplc` モードのバックエンドを起動できず（§3）。アダプタ単位では B-04 で確認。 |
| I-07 | OpenPLC モードで実 Runtime に接続した画面の確認 | BLOCKED | 同上。 |
| I-08 | 緊急時の施錠（Runtime を含む） | NOT IMPLEMENTED（Runtime 経由） | Runtime 経由の入力強制は未実装。シミュレーション経路のみ確認。 |

### 2.5 スクリーンショット（`docs/images/`）

| ファイル | 内容 | 結果 |
|---|---|---|
| 01-dashboard.png | ダッシュボード（シミュレーション） | PASS |
| 02-plc-status.png | PLC 接続状態（**シミュレーションモードでの表示**：「対象外」） | PASS（※OpenPLC モードの画面は BLOCKED） |
| 03-simulation.png | シミュレーション操作 | PASS |
| 04-rfid-authorized.png | カード認証 | PASS |
| 05-gate-unlocked.png | 解錠 | PASS |
| 06-passage-detected.png | 通過による施錠 | PASS |
| 07-emergency-active.png | 非常停止 | PASS |
| 08-event-history.png | イベント履歴 | PASS |
| 09-api-docs.png | `/docs`（FastAPI の Swagger） | PASS |
| 10-mobile-dashboard.png | 390 px 幅の表示 | PASS |

キャプチャのログ：[images/capture-log.json](images/capture-log.json)（コンソールエラー 0 件）。取得に使ったのは `docs/tools/capture-screenshots.mjs` です。

## 3. 実行制限（BLOCKED の理由）

1. **Python の実行がブロックされた**：テストの途中で、Windows のアプリケーション制御ポリシーが `backend\.venv\Scripts\python.exe` の実行を拒否するようになりました（`An Application Control policy has blocked this file`）。この制限は環境のセキュリティ設定によるものです。回避はせず、ブロックされる前に得た結果だけを記録しています。そのため、バックエンドの最終実行（B-13）と `openplc` モードの画面（I-06, I-07）は実行できていません。
2. **`openplc-cli` が未導入**：ST のコンパイルと OpenPLC Simulator での実行を確認できません（P-04, P-05）。
3. **Runtime 用の C++ 生成物がない**：OpenPLC Editor を使わずに、ST から Runtime 用のファイルを作れません（P-06）。
4. **ポート 8000 が別のプロセスに使われていた**：以前の別プロセス（PID 25984、旧コード）が 8000 番を使用していました。そのプロセスは終了させていません。検証は 8100 番で行いました。

## 4. 公式ドキュメントとの差異（実機で確認）

| 項目 | ドキュメント（API.md） | 実機（v4.4.0） |
|---|---|---|
| 状態の値 | `EMPTY` | `STATUS:EMPTY`（アダプタは両方に対応） |
| 停止（プログラム未ロード） | `PLC stopped successfully` など | `STOP:ERROR` |
| 開始（プログラム未ロード） | `START:OK` | `START:OK`（ただし状態は EMPTY） |
| 重複ユーザーの作成 | 401 | 実装では 409（ドキュメントの例とは異なる） |
| 認証なし | 記載なし | `401 {"msg":"Missing Authorization Header"}` |
| 最低 Editor 版 | 記載なし | `/api/capabilities` の `minEditorVersion` が **4.3.5**。本プロジェクトが記録する Editor 4.3.3 はこれより古い |

## 5. 既知の不具合と修正

- **修正済み**：ブラウザの `favicon.ico` の 404（`<link rel="icon" href="data:,">` で解消）。
- **設計変更（未検証）**：OpenPLC モードでは入出力を空にし、模擬操作を無効化、Runtime パネルを表示するようにしました。ブラウザでの OpenPLC モードの動作確認は BLOCKED（§3）のため、画面での確認はしていません。
- **未修正**：ダッシュボードと API に認証がありません（[README.md](../README.md) §16 で注意を記載）。
- **未修正**：Unity 版は、このセッションではビルドも PlayMode テストも行っていません。

## 6. 再現手順

```sh
backend/.venv/Scripts/python -m pytest -m "not integration" -v
OPENPLC_INTEGRATION=1 OPENPLC_URL=... OPENPLC_USERNAME=... OPENPLC_PASSWORD=... OPENPLC_CA_FILE=... backend/.venv/Scripts/python -m pytest -m integration -v
cd rules && python -m unittest -v
cd frontend && npx tsc -b && npm test && npm run build
```

Runtime の準備と環境変数は [SETUP.md](SETUP.md) を参照してください。
