# 스마트 교무실 모바일 (GitHub Pages 정적 웹앱)

PC 프로그램(`10.출결관리`)과 **동일한 Google 통합 시트(`출결기록` · `출결상세` · `상담일지` · `상담상세` · `할일관리` · `시간표`) 및 Google 캘린더**를 양방향으로 연동하는 **모바일 전용 정적 웹앱**입니다.

## 보안 특징
- 이 폴더(`mobile_web/`)에는 **학생 명단, 출결 데이터, `GOOGLE_CLIENT_SECRET`, `NEIS_API_KEY`, `GEMINI_API_KEY`가 전혀 포함되지 않습니다.**
- 선생님이 스마트폰에서 본인의 Google 계정으로 로그인하면 브라우저가 직접 본인 Google Drive의 통합 시트와 Google 캘린더에 접속합니다.

## GitHub Pages 배포 방법
1. 새 GitHub 저장소를 만들고 이 `mobile_web/` 폴더 안의 파일(`index.html`, `app.js`, `style.css`, `manifest.json`)을 올립니다.
2. GitHub 저장소 **Settings → Pages → Branch: `main` (`/ (root)` 또는 `/docs`)** 을 선택해 배포합니다.
3. **Google Cloud Console → API 및 서비스 → 사용자 인증 정보 → OAuth 2.0 클라이언트 ID**에서 **`승인된 자바스크립트 원본`** 에 배포된 주소(예: `https://<아이디>.github.io`)를 추가합니다.
4. PC 프로그램의 **[신학기 · 드라이브 · 설정]** 에서 **통합 구글 시트 양방향 동기화**를 1회 실행한 뒤, 모바일 웹앱에서 Google 로그인하면 바로 출결 입력·수정·삭제·할일·상담·시간표·일정이 양방향 동기화됩니다.

## 로컬 미리보기
PC 서버 실행 상태에서 `http://127.0.0.1:47420/mobile/` 로 접속하면 GitHub Pages에 올리기 전에 미리 동작을 확인할 수 있습니다.
