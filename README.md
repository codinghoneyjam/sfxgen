# CYBERSFX MK-VII — 무기·악기 사운드 스튜디오

사이버펑크 무기/악기 사운드 블록을 조합해 SFX를 만들고, 바로 듣고, WAV로 내보내는 브라우저 기반 사운드 디자인 스튜디오입니다.

## 가장 쉬운 실행 (추천) — Node 없이 더블클릭

**`CYBERSFX-MK-VII.html` 파일을 더블클릭하세요.**

- Node.js, 서버, 인터넷 연결이 필요 없습니다.
- 앱 코드와 Tailwind CSS가 HTML 하나에 모두 들어 있어 오프라인에서도 디자인이 유지됩니다.
- AI 생성은 **오프라인 로컬 생성기**로 동작합니다.
- Chrome / Edge 최신 버전을 권장합니다.

> 이 파일은 미리 빌드된 결과물입니다. 소스를 수정했다면 아래 [단일 HTML 다시 빌드](#단일-html-다시-빌드)를 실행하세요.

## 개발 모드로 실행 (Node 필요)

소스를 수정하면서 실시간으로 확인하려면 Node.js가 필요합니다.

**Windows:** `start-demo.cmd` 파일을 더블클릭하세요.

**Mac/Linux:**

```bash
sh start-demo.sh
```

데모 모드는 백엔드도, `gcloud` 로그인도 필요 없습니다. AI 생성 요청은 자동으로 **오프라인 로컬 생성기**로 대체됩니다.

> 전체 AI 모드로 실행하려면 `start.cmd`를 더블클릭하세요. 이 경우 `backend/.env.local`과 `gcloud auth application-default login`이 필요합니다.

## 단일 HTML 다시 빌드

소스를 수정한 뒤 더블클릭용 파일을 갱신하려면:

```bash
npm install
npm run build:standalone
```

결과물:

- `CYBERSFX-MK-VII.html` — 프로젝트 루트, 더블클릭용
- `frontend/dist/cybersfx-mk-vii.html` — 동일한 파일의 빌드 출력

> Tailwind는 빌드 시점에 CSS로 변환되어 HTML 안에 인라인됩니다. CDN이나 인터넷이 필요 없습니다.

## 주요 기능

- **단일음 집중 모드**: 블록 하나를 탭/클릭하면 그 소리만으로 화음·스트럼·아르페지오를 조합합니다.
- **드래그 & 드롭 멀티 합성**: 블록을 2D 캔버스에 놓고 좌우(발음 시간차)·상하(볼륨)를 조절합니다. 모바일에서는 블록을 탭해 추가한 뒤 손가락으로 노드를 끌 수 있습니다.
- **AI 한 줄 생성 + 오프라인 폴백**: 백엔드가 없거나 인증이 없으면 로컬 키워드 생성기가 즉시 패치를 만들어 줍니다.
- **자동 임시 저장**: 작업 내용이 0.8초 디바운스로 `localStorage`에 저장되고, 새로고침 시 복원 배너가 나타납니다.
- **실행 취소 / 다시 실행**: 최대 50단계, `Ctrl+Z` / `Ctrl+Shift+Z`.
- **프리셋 저장 다이얼로그**: 이름·태그·기존 프리셋 덮어쓰기를 지원합니다.
- **악기 프리셋 저장/가져오기**: 커스텀 악기 블록을 만들고 JSON으로 내보내거나 가져올 수 있습니다. 가져온 데이터는 스키마 검증을 거칩니다.
- **WAV 내보내기**: 오프라인 렌더링으로 현재 패치를 파일로 저장합니다.

## 시작하기

### 1. 의존성 설치

```bash
npm install
```

### 2. 백엔드 환경 변수

`backend/.env.local`에 아래 값이 필요합니다.

```env
API_BACKEND_HOST=127.0.0.1
API_BACKEND_PORT=5000
API_PAYLOAD_MAX_SIZE=7mb
GOOGLE_CLOUD_PROJECT=your-project-id
GOOGLE_CLOUD_LOCATION=us-central1
PROXY_HEADER=your-proxy-header
```

### 3. Google Cloud 인증 (AI 기능 사용 시)

AI 생성을 사용하려면 Application Default Credentials가 필요합니다.

```bash
gcloud auth application-default login
```

인증이 없어도 앱은 정상 동작하며, AI 요청 시 **로컬 생성기로 자동 대체**됩니다.

### 4. 실행

```bash
npm run dev
```

- 프론트엔드: Vite 개발 서버
- 백엔드: `http://localhost:5000`
- 헬스 체크: `GET /api/health`

## 스크립트

| 명령 | 설명 |
| --- | --- |
| `CYBERSFX-MK-VII.html` 더블클릭 | **가장 쉬운 실행** — Node·서버·인터넷 불필요 |
| `npm run build:standalone` | 단일 HTML 재빌드 (`CYBERSFX-MK-VII.html` 생성) |
| `start-demo.cmd` / `sh start-demo.sh` | 개발 모드 — 백엔드·gcloud 없이 프론트엔드만 실행 |
| `start.cmd` | 프론트엔드 + 백엔드 전체 모드 |
| `npm run demo` | 프론트엔드만 실행 (백엔드·gcloud 불필요) |
| `npm run dev` | 프론트엔드 + 백엔드 동시 실행 |
| `npm run dev-frontend` | 프론트엔드만 실행 |
| `npm run dev-backend` | 백엔드만 실행 |
| `npm run build --prefix frontend` | 일반 프로덕션 빌드 (여러 파일) |
| `npm run typecheck --prefix frontend` | TypeScript 타입 검사 |

## 프로젝트 구조

```
frontend/
  App.tsx                     # 메인 상태·자동저장·Undo/Redo·AI·저장 다이얼로그
  components/
    SoundBlockPalette.tsx     # 블록 팔레트, AI 입력, 저장된 SFX 목록
    FusionStage.tsx           # 단일음 조합 + 2D 드래그 캔버스
    InstrumentPresetStudio.tsx# 악기 프리셋 제작/가져오기/내보내기
  services/
    audioEngine.ts            # Web Audio 합성·오프라인 렌더·WAV 인코딩
    geminiService.ts          # Gemini 호출·검증·헬스 체크
    localPatchGenerator.ts    # 오프라인 키워드 기반 패치 생성
  lib/patch.ts                # 패치/프리셋 정규화·검증
backend/
  server.js                   # Vertex AI 프록시, SSRF/레이트리밋, /api/health
```

## GitHub에 연결하기

### 1. 로컬 저장소 준비

이 폴더는 이미 `main` 브랜치와 첫 커밋이 준비되어 있습니다. 새로 복사한 폴더라면:

```bash
git init -b main
git add .
git commit -m "CYBERSFX MK-VII: offline standalone build"
```

### 2. GitHub에 빈 저장소 만들기

브라우저에서 <https://github.com/new> 접속:

- **Repository name** 입력
- **Public / Private** 선택
- **README, .gitignore, license는 추가하지 않기** (로컬에 이미 있음)
- **Create repository** 클릭

### 3. 원격 연결 및 업로드

```bash
git remote add origin https://github.com/<내-아이디>/<저장소-이름>.git
git push -u origin main
```

첫 push 때 GitHub 로그인 창이 뜨면 로그인하면 됩니다. (Git for Windows의 Credential Manager 사용)

### 4. 이후 수정했을 때

```bash
npm run build:standalone
git add .
git commit -m "변경 내용"
git push
```

> `backend/.env.local`, `node_modules/`, `dist/`는 `.gitignore`로 제외됩니다. API 키가 담긴 파일은 절대 커밋하지 마세요.

## 참고

- 이 프로젝트는 데모/프로토타이핑 목적입니다. 프로덕션 배포 전에는 인증·CORS·로깅 정책을 별도로 검토하세요.
- `PROXY_HEADER`는 shim 식별용 값이며 실제 인증 수단이 아닙니다.
