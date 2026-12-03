# AI PLC Studio

[English](README.en.md) · [日本語](README.md) · [Português](README.pt.md)

> ⚠️ **安全上の注意**：本プロジェクトは **シミュレーションおよび低電圧の模型（maquete）専用** です。
> 実際のドア・ゲート・非常停止回路・避難制御・産業機械には接続しないでください。
> AIが PLC に直接書き込むことはありません。

## 1. プロジェクト概要

**AI PLC Studio** は、PLC制御（ラダー図・ストラクチャードテキスト）の基礎を学ぶための
教育用プロジェクトです。題材は **スマートビルの受付にある改札（ターンスタイル）** で、
次の要素を一つのシステムとして組み上げています。

- **PLCプログラム**（IEC 61131-3 のストラクチャードテキスト、ST）による改札ロジック
- **Python のシミュレーションエンジン**（PLCロジックと同じ動作を再現）
- **FastAPI バックエンド**（入力検証、イベント履歴、PLCとの接続）
- **React ダッシュボード**（状態監視と操作）
- **OpenPLC Runtime v4 へのアダプタ**（実機ではなく公式 Runtime コンテナに接続）
- **Unity による 3D 受付シーン**（別フォルダ `unity/`、詳細は [unity/README.md](unity/README.md)）

ポートフォリオ（HAL名古屋）として作成しており、「何が動き、何が未実装か」を正直に示すことを重視しています。

## 2. 開発背景・目的

工場や建物の制御では、PLC が入力（カード読取、センサー、非常停止）を読み、
出力（ゲートの電磁ロック）を決めます。このとき、**安全側に倒す優先順位**（非常停止が最優先、
起動直後は必ず施錠）が正しく実装されているかが重要です。

本プロジェクトの目的は次のとおりです。

1. ST で書いた制御ロジックを、Python の独立した実装と **同じシナリオで照合** する。
2. 同じ API・ダッシュボードから、**シミュレーション** と **OpenPLC Runtime** を切り替えて扱えるようにする。
3. 接続失敗や認証失敗のときに **黙ってシミュレーションに切り替えない** ことを保証する。

## 3. 解決したい課題

| 課題 | 本プロジェクトでの対応 |
|---|---|
| PLCロジックの動作確認を実機なしで行いたい | Python エンジンと共有シナリオ（`plc/scenarios/catraca.json`）で自動テスト |
| ST と Python の挙動がずれる危険 | 同じシナリオを両方で実行し、結果を比較 |
| OpenPLC との接続方法が分かりにくい | 公式 Runtime v4 の REST API に合わせたアダプタと、実 Runtime に対する統合テスト |
| 接続が切れたときの挙動が曖昧 | 503／502／409 などのエラーを明示し、状態は「不明」と表示 |
| 「動く」と言えるかの根拠がない | テスト結果とスクリーンショットを [docs/TEST_REPORT.md](docs/TEST_REPORT.md) に記録 |

## 4. 主な機能

- **改札ロジック**：RFID 認証の立ち上がりで解錠、通過センサーで即施錠、非常停止が最優先、5 秒で自動施錠、起動直後は施錠。
- **2つの動作モード**（API の `mode` で常に表示）
  - `simulation`：Python エンジンによる模擬（OpenPLC ではありません）
  - `openplc`：OpenPLC Runtime v4 への REST 接続（認証・状態取得・開始/停止・ZIP 送信・コンパイル状態）
- **ダッシュボード**：ゲートの状態、PLC 入出力、PLC 接続状態、システム設定、シミュレーション操作、イベント履歴。日本語・英語・ポルトガル語に切り替え可能。
- **イベント履歴** とリアルタイム更新（WebSocket `/ws`）。
- **カード管理**：登録・変更・削除（SQLite に保存）。

## 5. システム構成

| 層 | 役割 | 実装 |
|---|---|---|
| PLCロジック | 改札の制御（ST） | `plc/catraca/pous/programs/main.st` |
| 制御エンジン（模擬） | ST と同じ動作の Python 版 | `rules/turnstile.py` |
| バックエンド | API、イベント、PLC との接続 | `backend/app/` |
| OpenPLC アダプタ | Runtime v4 REST 接続 | `backend/app/openplc.py` |
| ダッシュボード | 監視と操作 | `frontend/src/` |
| 3D 受付（任意） | Unity クライアント | `unity/SmartBuilding/` |

## 6. アーキテクチャ図

```mermaid
flowchart LR
    subgraph UI["クライアント"]
        DASH["React ダッシュボード"]
        UNITY["Unity 3D（任意）"]
    end
    subgraph BE["FastAPI バックエンド"]
        API["REST / WebSocket"]
        ST["Station（模擬デバイス）"]
        SIM["SimulatedPlc<br/>rules/turnstile.py"]
        OPC["OpenPlcRuntimePlc<br/>openplc.py"]
        DB[("SQLite<br/>カード・イベント")]
    end
    RT["OpenPLC Runtime v4<br/>(HTTPS :8443, JWT)"]

    DASH -- "/api, /ws" --> API
    UNITY -- "/api" --> API
    API --> ST
    ST --> DB
    ST -- "PLC_MODE=simulation" --> SIM
    ST -- "PLC_MODE=openplc" --> OPC
    OPC -- "REST（login, status, start-plc, upload-file…）" --> RT
```

> モードの違い：**Python シミュレーション**と **OpenPLC Simulator**、**OpenPLC Runtime v4** は別物です。
> 詳しくは [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) を参照してください。

## 7. 使用技術

- **PLC**：IEC 61131-3 ST、OpenPLC Editor 4.3.3（記録上の使用版）、OpenPLC Runtime v4.4.0（Docker 公式イメージ）
- **バックエンド**：Python 3.11、FastAPI 0.115.6、Uvicorn 0.32.1、httpx 0.28.1、python-multipart 0.0.20、pytest 8.3.4
- **フロントエンド**：React 18.3.1、TypeScript 5.6.3、Vite 5.4.11、Tailwind CSS 4.0.17、Vitest 2.1.8
- **3D（任意）**：Unity 6000.0.60f1
- **画面キャプチャ**：Playwright（プロジェクトの依存関係には含めていません。[docs/tools/capture-screenshots.mjs](docs/tools/capture-screenshots.mjs) を参照）

## 8. ディレクトリ構成

```
OpenPLC-Project/
├── README.md / README.en.md / README.pt.md   … 日本語（主）・英語・ポルトガル語
├── .env.example                              … 環境変数の雛形（秘密情報なし）
├── backend/
│   ├── app/                                  … FastAPI（main, station, plc, openplc, errors, db）
│   └── tests/                                … pytest（API・アダプタ・統合テスト）
├── rules/                                    … Python 制御エンジンと単体テスト
├── plc/
│   ├── catraca/                              … OpenPLC プロジェクト（main.st）
│   └── scenarios/catraca.json                … ST と Python で共有する検証シナリオ
├── frontend/                                 … React ダッシュボード
├── unity/                                    … Unity 3D 受付（任意）
├── docs/
│   ├── ARCHITECTURE.md / PLC_LOGIC.md / SETUP.md / TEST_REPORT.md
│   ├── images/                               … 実際の画面キャプチャ
│   ├── tools/capture-screenshots.mjs         … キャプチャ用スクリプト
│   └── ladder.md / validacao-openplc.md      … ラダー版・手動検証表
└── project.json, library.json, devices/      … 元の「PLC PROJETO」（変更なし）
```

## 9. セットアップ手順

詳細は [docs/SETUP.md](docs/SETUP.md) にあります。要点は次のとおりです。

```sh
# Python（バックエンドとテスト）
py -3.11 -m venv backend/.venv
backend/.venv/Scripts/python -m pip install fastapi==0.115.6 "uvicorn[standard]==0.32.1" pytest==8.3.4 httpx==0.28.1 python-multipart==0.0.20

# Node.js（ダッシュボード）
cd frontend && npm install && cd ..
```

Python 3.11 と Node.js（検証環境：v26.13.0）で動作を確認しています。

## 10. 起動方法

```sh
# 1) バックエンド（ポート 8000、モード: simulation）
backend/.venv/Scripts/python -m uvicorn backend.app.main:create_app --factory --port 8000

# 2) ダッシュボード（ポート 5173。/api と /ws は 8000 へ転送）
cd frontend && npm run dev
```

ブラウザで <http://localhost:5173> を開きます。API の仕様は <http://localhost:8000/docs> で確認できます。

OpenPLC Runtime を使う場合は `PLC_MODE=openplc` と `OPENPLC_*` の環境変数を設定します（[docs/SETUP.md](docs/SETUP.md)）。

## 11. 操作方法

ダッシュボードの **シミュレーション操作** パネルで次を行います。

1. **カードを選ぶ**：`CARD-0001`（入場許可）、`CARD-0002`（許可なし）、未登録のカード。
2. **カードをかざす**：入場許可なら改札が解錠され、5 秒後に自動で施錠されます。
3. **通過を模擬**：通過センサーが有効になり、改札は即座に施錠されます。
4. **非常停止を有効化**：ゲートが施錠され、カードを当てても解錠されません。解除すると、その後のカードで再び解錠できます。

**PLC接続状態** パネルは、`openplc` モードでは Runtime への到達性・認証・PLC 状態を表示し、
開始・停止・ZIP の送信ができます（エンジニア以上の権限が必要です）。
`simulation` モードでは「このモードでは使用しない」と表示されます。

イベントは下部の **イベント履歴** に新しい順で表示されます。

## 12. PLCシミュレーションのテスト方法

PLC ロジックは、同じシナリオを **Python エンジン** で自動実行して検証します。

```sh
cd rules && python -m unittest -v
```

- `rules/test_turnstile.py`：境界条件（起動直後の施錠、繰り返しカード、非常停止の優先、タイムアウト中の非常停止など）
- `rules/test_scenarios.py`：`plc/scenarios/catraca.json` の 8 シナリオを 20 ms 周期で実行

OpenPLC Simulator での手動確認手順は [docs/validacao-openplc.md](docs/validacao-openplc.md) にあります。
この手順は **まだ実施していません**（`openplc-cli` 未インストールのため）。詳細は [docs/TEST_REPORT.md](docs/TEST_REPORT.md) を参照してください。

## 13. API仕様

FastAPI が生成する仕様は <http://localhost:8000/docs>（Swagger UI）で見られます。

| メソッド | パス | 説明 | 有効なモード |
|---|---|---|---|
| GET | `/api/health` | バックエンドの状態（Runtime には接続しない） | 両方 |
| GET | `/api/config` | 有効な設定（**秘密情報は値を返さず**、設定の有無のみ） | 両方 |
| GET | `/api/state` | PLC の状態（モード、接続、入出力） | 両方 |
| POST | `/api/rfid/swipe` | カードをかざす `{card_id}` | simulation |
| POST | `/api/sensors/passage` | 通過を模擬（204） | simulation |
| POST | `/api/emergency` | 非常停止の ON/OFF `{active}`（204） | simulation |
| GET | `/api/events?limit=` | イベント履歴（新しい順） | 両方 |
| GET / PUT / DELETE | `/api/cards[/{card_id}]` | カードの管理 | 両方 |
| GET | `/api/runtime` | Runtime への接続状態（ライブ確認） | 両方（simulation は対象外と表示） |
| POST | `/api/runtime/start` | PLC を開始 | openplc |
| POST | `/api/runtime/stop` | PLC を停止 | openplc |
| POST | `/api/runtime/upload` | ZIP（OpenPLC Editor が生成）を送信し、コンパイル開始 | openplc |
| GET | `/api/runtime/compilation` | コンパイル状態 | openplc |
| GET | `/api/runtime/logs?limit=` | Runtime のログ（末尾） | openplc |
| WS | `/ws` | 状態とイベントのリアルタイム配信 | 両方 |

エラー応答の形式は `{"detail": "..."}` です。

| 状況 | HTTP |
|---|---|
| Runtime に接続できない（拒否・タイムアウト） | 503 |
| 認証失敗、権限不足、Runtime の 5xx | 502 |
| そのモードでは使えない操作、Runtime が操作を拒否 | 409 |
| 入力の検証エラー | 422 |

**未実装**：OpenPLC Runtime の変数（入出力）の読み書き。Runtime の REST API には該当するエンドポイントがありません。
変数の監視には WebSocket `/api/debug` が候補になりますが、プロトコルを検証していないため実装していません。

## 14. テスト結果

詳細と実行日時は [docs/TEST_REPORT.md](docs/TEST_REPORT.md) にあります。要約は次のとおりです。

| 区分 | 結果 |
|---|---|
| バックエンド（単体・モック・API） | 36 件 PASS（実行時点）|
| OpenPLC Runtime v4.4.0 との統合テスト | 6 件 PASS（実機コンテナに対して実行） |
| 制御エンジン（単体・シナリオ） | 14 件 PASS |
| フロントエンド（型検査・単体テスト・ビルド） | PASS |
| OpenPLC でのプログラム実行（ST の実行確認） | BLOCKED（下記参照） |

> ⚠️ 実行環境の制限：テストの最終実行時、Windows のアプリケーション制御ポリシーにより
> 仮想環境の Python がブロックされました。バックエンドのテストは、ブロックされる前に実行した結果です。
> 詳細は [docs/TEST_REPORT.md](docs/TEST_REPORT.md) を参照してください。

## 15. スクリーンショット

実際に起動したアプリケーションを、Playwright（Microsoft Edge）で撮影しています。モックや生成画像は使っていません。
すべてシミュレーションモードの値で、カードや通過はダッシュボードのボタンから操作しています。

### 15.1 ダッシュボード全体

![ダッシュボード](docs/images/01-dashboard.png)

左側に**プロジェクト情報とデバイスの状態**、中央に**改札の状態・PLC入出力・PLC接続状態**、右側に**シミュレーション操作・システム設定**、下部に**イベント履歴**を配置しています。画面上部のバッジ「シミュレーションモード」は、この画面が OpenPLC ではなく Python の模擬エンジンの値であることを示します。

### 15.2 PLC接続状態

![PLC接続状態](docs/images/02-plc-status.png)

シミュレーションモードでは「OpenPLC Runtime を使用しません」と表示されます。OpenPLC モード（`PLC_MODE=openplc`）では、ここに接続先・到達性・認証の結果・PLC の状態が表示され、開始・停止・ZIP の送信ボタンが有効になります。※この画像はシミュレーションモードのものです。OpenPLC モードの画面は実機接続の検証が必要なため、まだ撮影していません。

### 15.3 シミュレーション操作

![シミュレーション](docs/images/03-simulation.png)

カードを選び「カードをかざす」を押すと RFID 認証を模擬します。「通過を模擬」は通過センサー、「非常停止を有効化」は運用ロックです。OpenPLC モードでは、これらの操作は無効になり、その理由が表示されます。

### 15.4 カード認証（入場許可）

![認証](docs/images/04-rfid-authorized.png)

`CARD-0001`（入場許可）をかざすと、「直近のアクセス」に「入場許可」が表示されます。認証されたカードは、PLC の R_TRIG（立ち上がり検出）で一度だけ解錠を指示します。

### 15.5 解錠状態

![解錠](docs/images/05-gate-unlocked.png)

改札の図が開き、状態が「解錠」になります。PLC の出力 `GATE_UNLOCK` が TRUE であることを示しています。解錠は 5 秒後に自動で終わり、施錠に戻ります。

### 15.6 通過による施錠

![通過](docs/images/06-passage-detected.png)

解錠中に通過センサーが反応すると、改札はすぐに施錠されます。通過を待たずに 5 秒が経過した場合も同様に施錠されます。

### 15.7 非常停止

![非常停止](docs/images/07-emergency-active.png)

非常停止（運用ロック）が有効になると、`EMERGENCY_ACTIVE` の警告が表示され、改札は施錠されたままです。この状態でカードをかざしても解錠されません。PLC ロジックでは、非常停止が最優先です。

### 15.8 イベント履歴

![イベント](docs/images/08-event-history.png)

カード認証・改札の解錠と施錠・通過・非常停止の操作が、新しい順に記録されます。WebSocket で届いたイベントは再読み込みなしで表示されます。

### 15.9 API ドキュメント

![API](docs/images/09-api-docs.png)

FastAPI が自動生成する Swagger UI（`/docs`）です。各エンドポイントの入力・出力と、接続先（`/api/runtime` など）を確認できます。

### 15.10 スマートフォン表示

![モバイル](docs/images/10-mobile-dashboard.png)

幅 390 px での表示です。パネルは縦に並び、横スクロールは発生しません。

## 16. セキュリティ・安全上の注意

- **用途**：シミュレーションと低電圧の模型のみ。実際の施錠・避難・非常停止機能には使用しないでください。
- **認証情報**：`OPENPLC_USERNAME` / `OPENPLC_PASSWORD` は環境変数で渡し、コードや Git に含めません。`/api/config` は値を返しません。
- **TLS**：Runtime の HTTPS 証明書は `OPENPLC_CA_FILE` で検証します。`OPENPLC_VERIFY_TLS=false` は検証を無効化するため、実験環境以外で使わないでください。
- **トークン**：Runtime の JWT は公式ドキュメントの記載では 15 分で失効します（本プロジェクトでの失効確認は未実施）。失効時（401）は自動で再ログインし、1 回だけ再試行します。
- **フォールバック禁止**：`openplc` モードで Runtime に接続できない場合、シミュレーションへ切り替えず、エラーを返します。
- **Runtime の権限**：start・stop・アップロードには engineer 以上の権限が必要です。運用用のアカウントは最小権限で作成してください。
- **既知の注意点**：ダッシュボードとバックエンドには認証機能がありません。ローカルネットワーク以外には公開しないでください。

## 17. 現在の制限事項

- **OpenPLC Runtime の変数監視・強制は未実装**：REST API には入出力の読み書きがありません。`openplc` モードでは RFID・通過・非常停止の模擬はできません（409 を返します）。
- **ZIP の送信とコンパイル**：Runtime は OpenPLC Editor が生成した C++ を必要とします。`main.st` だけの ZIP ではコンパイルは失敗します（実機で確認済み）。
- **Runtime の動作確認は限定的**：起動・停止は「プログラム未ロード」の状態でのみ確認しています。ST のプログラムを実行した確認はしていません。
- **ST の実行確認は未実施**：`openplc-cli` が現在の環境にないため、ST のコンパイルと実行の手動検証は未完了です。
- **Runtime の API ドキュメントとの差異**：公式ドキュメントでは状態が `EMPTY` などと書かれていますが、実機は `STATUS:EMPTY` を返します。アダプタはこの両方に対応しています。stop の成功応答は実機で確認できていません。
- **認証・権限なし**：ダッシュボードと API は利用者の認証を持ちません。
- **Unity 版**：このセッションではビルドも PlayMode テストも実行していません（[unity/README.md](unity/README.md) の手順が必要です）。
- **データ**：SQLite の単一ファイルです。複数インスタンスでの共有は想定していません。

## 18. 今後の開発予定

- OpenPLC Editor で ST から C++ を生成し、生成済みプロジェクトの ZIP を送信・コンパイルする手順を確立する。
- `openplc-cli` を使い、OpenPLC Simulator での ST の手動・自動検証を完了する。
- Runtime の WebSocket `/api/debug` のプロトコルを検証し、変数の監視に対応する。
- ダッシュボードへの認証（ロールごとの操作制限）の追加。
- Raspberry Pi での物理的な模型（低電圧・非安全回路）の検証。
- Unity 版の PlayMode テストを CI で実行できるようにする。

## 19. ライセンス

このリポジトリには **LICENSE ファイルがありません**。利用条件は作者に確認してください。
OpenPLC Runtime、Unity、各ライブラリはそれぞれのライセンスに従います。
