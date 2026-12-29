# 작업일지

출근·퇴근 시간과 그날 한 작업을 기록하는 웹앱.

- `npm install` 후 `npm run dev`: 개발 서버
- `npm test`: 시간 계산 테스트
- `npm run build`: 배포용 빌드 (`dist/`)
- `npm run build:preview`: 미리보기용 단일 HTML (`dist-preview/`)

## 배포

`main`에 올리면 깃허브 액션이 테스트와 빌드를 거쳐 깃허브 페이지에 배포한다. 저장소 설정의 Pages에서 Source를 `GitHub Actions`로 한 번 골라 둔다. 배포된 주소에서 휴대폰이나 PC에 앱으로 설치할 수 있다.

## Windows 위젯

`desktop/`은 배포된 웹앱의 위젯 화면(`src/Mini.tsx`)을 바탕화면에 띄우는 Electron 프로그램이다. 화면은 웹앱에서 가져오므로 웹앱을 배포하면 위젯도 바뀐다.

- 구글이 앱 안의 로그인을 막아서, 브라우저에서 로그인하고 `worklog-widget://` 주소로 돌아온다.
- `desktop/`을 고치고 `desktop/package.json`의 `version`을 올려 `main`에 올리면, 깃허브 액션이 Windows에서 확인한 뒤 설치 파일을 릴리스에 올린다. 설치된 위젯(1.2.0부터)은 가장 최근 릴리스의 `latest.yml`을 보고 스스로 업데이트한다. 그래서 이 저장소의 릴리스는 위젯에만 쓴다.
- 확인: `npm run build:preview` 후 `desktop`에서 `npm install`, `node check.mjs`

## 구글 로그인 (Firebase)

1. Firebase 콘솔에서 프로젝트를 만들고 Authentication의 Google 로그인과 Firestore를 켠다.
2. Authentication의 승인된 도메인에 배포 주소(`아이디.github.io`)를 넣는다.
3. `.env.example`을 `.env.production`으로 복사해 설정값을 넣는다. 이 값은 브라우저에 공개되는 식별자라 저장소에 있어도 된다. 기록은 `firestore.rules`가 지킨다. 값이 없으면 로그인 없이 기기에만 저장한다.
4. Firestore의 규칙에 `firestore.rules`를 붙여 넣고 `ADMIN_EMAIL`을 관리자 구글 이메일로 바꾼다. 이메일은 저장소에 올리지 않는다.

## 데이터 구조와 공개 범위

- `users/{uid}/days`: 작업 기록 전체. 본인만 읽는다.
- `users/{uid}/workouts`: 운동 기록 전체. 본인만 읽는다.
- `users/{uid}/settings/tags`: 고르는 목록에서 지운 태그, 태그 순서와 바꾼 이름, 주간 목표, 반복 할 일, 프로젝트와 날짜 없이 적은 할 일, 메모, 위젯의 탭 색, 캘린더 연결. 본인만 읽는다.
- `shares/{uid}/months`: 날짜별 작업·운동 시간(분)만. 본인과 수락한 친구만 읽는다.
- `live/{uid}`: 지금 작업 중, 운동 중인지와 시작 시각. 본인과 수락한 친구만 읽는다.
- `cheers`: 친구에게 보낸 응원 날짜. 보낸 사람과 받은 사람만 읽는다.
- `friendships`, `profiles`, `codes`: 친구 관계, 별명, 초대 코드
- `visits`: 방문 집계. 관리자만 읽는다.

## 구글 캘린더

- Firebase와 같은 Google Cloud 프로젝트에서 Google Calendar API를 켠다.
- 권한은 `calendar.app.created` 하나만 쓴다. 이 앱이 만든 ‘작업일지’ 캘린더만 다루고, 원래 있던 일정은 읽지 못한다.
- 서버가 없어서 토큰은 약 한 시간만 쓸 수 있다. 그동안은 저절로 보내고, 지나면 출근·퇴근이나 운동 시작·끝 버튼을 누를 때 다시 받는다.
