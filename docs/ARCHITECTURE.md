# アーキテクチャ

このドキュメントは **現在の実装** を説明します（将来の構想ではありません）。
Python シミュレーション、OpenPLC Simulator、OpenPLC Runtime v4 は別のものです。

## 1. 3 つの実行方式の違い

| 項目 | Python シミュレーション | OpenPLC Simulator | OpenPLC Runtime v4 |
|---|---|---|---|
| 実体 | `rules/turnstile.py`（Python） | OpenPLC Editor 内蔵の模擬ターゲット | 公式 Docker イメージ（`ghcr.io/autonomy-logic/openplc-runtime`） |
| ST を実行するか | いいえ（同じ動作を Python で再現） | はい（ST をコンパイルして実行） | はい（ただし Editor が生成した C++ が必要） |
| 本プロジェクトでの扱い | `PLC_MODE=simulation` の既定の動作 | 手動検証（[validacao-openplc.md](validacao-openplc.md)） | `PLC_MODE=openplc` のアダプタ接続先 |
| 入力（RFID・通過・非常停止）の模擬 | できる | GUI で変数を強制（手動） | できない（REST に変数の読み書きがない） |
| 自動テスト | `rules/` と `backend/tests/` で実施 | 未実施（`openplc-cli` 未導入） | 統合テストで接続・認証・状態・開始／停止を確認 |
| 状態 | 実装・テスト済み | 手順書のみ | アダプタ実装・一部確認済み |

## 2. コンポーネント構成

```mermaid
flowchart TB
    subgraph Frontend["frontend/（React + Vite）"]
        UI["App.tsx<br/>概要・PLC接続・改札・I/O・操作・設定・履歴"]
        I18N["i18n.ts（ja / en / pt）"]
        LIVE["useLive / live.ts<br/>WebSocket 購読"]
        APIC["api.ts"]
    end
    subgraph Backend["backend/app/（FastAPI）"]
        MAIN["main.py<br/>ルーティング・例外変換・WebSocket"]
        STN["station.py<br/>模擬デバイス（RFID・通過・非常停止）"]
        PLC["plc.py<br/>モード選択 make_plc()"]
        SIMP["SimulatedPlc"]
        OPCP["OpenPlcRuntimePlc"]
        OPCC["openplc.py<br/>OpenPlcClient（httpx, JWT）"]
        ERR["errors.py<br/>PlcError と HTTP 状態"]
        DB["db.py<br/>SQLite（cards, events）"]
    end
    ENG["rules/turnstile.py<br/>制御エンジン（ST と同等）"]
    ST["plc/catraca/pous/programs/main.st"]
    RT["OpenPLC Runtime v4<br/>https://127.0.0.1:8443/api"]

    UI --> I18N
    UI --> LIVE
    UI --> APIC
    APIC -- "/api" --> MAIN
    LIVE -- "/ws" --> MAIN
    MAIN --> STN
    MAIN --> DB
    MAIN --> PLC
    STN --> DB
    PLC --> SIMP
    PLC --> OPCP
    SIMP --> ENG
    OPCP --> OPCC
    OPCC -- "HTTPS + Bearer JWT" --> RT
    MAIN -. "例外" .-> ERR
    ENG -. "同じ論理" .- ST
```

## 3. モードの切り替え

`PLC_MODE` 環境変数で選びます（既定値は `simulation`）。起動時に一度だけ決まり、API の `mode` と `/api/state` で常に確認できます。

```mermaid
sequenceDiagram
    participant U as ユーザー
    participant D as ダッシュボード
    participant B as バックエンド
    participant R as OpenPLC Runtime
    U->>D: カードをかざす（simulation）
    D->>B: POST /api/rfid/swipe
    B->>B: Station → SimulatedPlc → Turnstile.scan()
    B-->>D: {granted, reason}（WebSocket で状態も配信）
    Note over B,R: PLC_MODE=openplc の場合
    D->>B: POST /api/runtime/start
    B->>R: GET /api/login（資格情報は環境変数）
    R-->>B: access_token（15 分）
    B->>R: GET /api/start-plc
    R-->>B: START:OK
    B->>R: GET /api/status
    R-->>B: STATUS:EMPTY
    B-->>D: {result, plc_status}
```

`openplc` モードでは、RFID・通過・非常停止の模擬は **409 を返します**。シミュレーションへ切り替えることはありません。

## 4. OpenPLC アダプタ（`backend/app/openplc.py`）

| 操作 | Runtime の API | 備考 |
|---|---|---|
| 認証 | `POST /api/login` | トークンを保持。401 のとき 1 回だけ再ログイン |
| 到達性 | `GET /api/ping` | `PING:OK` |
| 状態 | `GET /api/status` | `STATUS:<X>` の接頭辞を取り除く |
| 開始 | `GET /api/start-plc` | `START:OK` のみ成功扱い。PLC が RUNNING かは状態で確認 |
| 停止 | `GET /api/stop-plc` | `ERROR` を含む応答は拒否として扱う |
| 送信 | `POST /api/upload-file` | multipart の `file`（ZIP）。10 MB まで |
| コンパイル状態 | `GET /api/compilation-status` | |
| ログ | `GET /api/runtime-logs` | 末尾 N 件 |

エラーの対応は次のとおりです。

| 状況 | 例外 | HTTP |
|---|---|---|
| 接続拒否・DNS・タイムアウト | `PlcUnavailable` | 503 |
| 資格情報なし・不一致・403 | `OpenPlcAuthError` | 502 |
| 5xx・JSON 以外の応答 | `OpenPlcProtocolError` | 502 |
| Runtime が操作を拒否（START:ERROR_* など） | `PlcRejected` | 409 |
| モードに存在しない操作 | `PlcNotSupported` | 409 |

TLS は既定で検証します。自己署名証明書は `OPENPLC_CA_FILE` で指定します。

## 5. 制御ロジックの流れ（simulation）

1 回のスキャン（20 ms、ST の `task0` と同じ周期）は次の順で行われます。

1. 有効なパルス（RFID・通過）を、200 ms 後に FALSE へ戻す。
2. `Turnstile.scan()` を呼ぶ（ST の `main` と同じ順序）。
3. 出力 `GATE_UNLOCK` が変わったときだけ `gate` イベントを記録し、WebSocket で配信する。

詳細は [PLC_LOGIC.md](PLC_LOGIC.md) を参照してください。

## 6. 主要な設計判断

- **フォールバック禁止**：`openplc` モードの失敗を、シミュレーションの成功として返さない。
- **秘密情報**：資格情報は環境変数だけで受け取り、`/api/config` は設定の有無だけを返す。
- **ST と Python の同等性**：同じ `plc/scenarios/catraca.json` を両方で実行する。
- **Runtime のポーリングなし**：`/api/runtime` を開いたときだけ問い合わせる。`/api/state` は通信しない。
- **ブロッキング I/O**：Runtime 呼び出しは同期関数（FastAPI のスレッドプール）で行い、スキャンループを止めない。

## 7. 既知の制限

- REST API で PLC の変数を読み書きできないため、OpenPLC モードでは入出力の監視・強制を行わない。
- Runtime にアップロードする ZIP は OpenPLC Editor が生成したものが必要。
- 認証のないダッシュボードと API は、ローカル環境でのみ使用する。
