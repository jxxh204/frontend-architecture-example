# 화면 하나로 보는 프론트엔드 설계

도서관 대출 현황 화면 하나를 네 계층으로 나눠 만든 예시예요. 기능은 작게 두고, 코드가 어디에 있어야 하고 무엇을 몰라야 하는지가 잘 보이게 했어요.

```bash
npm install
npm run dev     # 화면 띄우기
npm test        # 테스트
npm run lint    # 의존성 규칙 검사
```

## 전체 그림

화살표는 import 방향이에요. 거꾸로 가는 화살표는 없어요.

```mermaid
flowchart TD
  ui["<b>UI</b> · src/ui<br/>대출 화면을 조립해요"]
  api["<b>API</b> · src/api<br/>서버 응답을 도메인 타입으로 바꿔요"]
  ds["<b>디자인 시스템</b> · src/design-system<br/>버튼, 카드, 색"]
  domain["<b>도메인</b> · src/domain<br/>대출이 무엇이고 언제 연체인지"]

  ui --> ds
  ui --> api
  ui --> domain
  api --> domain
```

| 계층 | 아는 것 | 모르는 것 | 언제 고치나요 |
| --- | --- | --- | --- |
| 디자인 시스템 | 색, 간격, 버튼 모양 | 대출이 무엇인지 | 디자인이 바뀔 때 |
| UI | 나머지 세 계층 | 서버 필드 이름 | 화면이 바뀔 때 |
| 도메인 | 대출 규칙 | 리액트, 서버, 화면 | 업무 규칙이 바뀔 때 |
| API | 서버 필드, 도메인 타입 | 리액트, 화면 | 서버가 바뀔 때 |

고치는 이유가 다른 코드를 떼어 놓은 거예요. 그래서 하나가 바뀔 때 고칠 폴더가 정해져 있어요.

## 데이터가 지나가는 길

연체된 책 한 권이 화면에 나오기까지예요.

| 순서 | 파일 | 값 |
| --- | --- | --- |
| 1. 서버가 준 값 | `public/api/loans.json` | `due_ymd: "20270103"`, `return_yn: "N"` |
| 2. 도메인 타입으로 변환 | `src/api/loan.ts`의 `toLoan` | `dueDate: "2027-01-03"`, `isReturned: false` |
| 3. 규칙으로 판단 | `src/domain/loan.ts`의 `getLoanStatus` | `"overdue"` |
| 4. 화면의 말로 변환 | `LoanItem.tsx`의 `BADGE` | `tone: "danger"`, `"연체"` |
| 5. 그리기 | `LoanCard.tsx`, `Badge.tsx` | 빨간 글씨 "연체" |

서버가 `due_ymd`를 다른 이름으로 바꾸면 2번 파일만 고쳐요. "반납일 다음 날까지는 봐주자"로 규칙이 바뀌면 3번만 고쳐요.

## UI 안쪽은 도메인 폴더와 3뎁스

대출 화면에 필요한 훅, 상태, 컴포넌트는 `src/ui/loan` 폴더 하나에 모여 있어요. 그 안은 깊이에 따라 하는 일이 달라요.

```txt
src/ui/loan/                      도메인 폴더
├── index.tsx                     1뎁스  화면에 무엇이 있는지
├── state.ts                      페이지 상태 (Jotai)
├── hooks/                        서버와 상태를 만나는 자리
└── components/
    ├── LoanFilter/
    │   ├── index.tsx             2뎁스  상태와 이벤트 연결
    │   └── components/
    │       └── FilterTabs.tsx    3뎁스  받은 것만 그리기
    └── LoanList/
        ├── index.tsx             2뎁스  불러오는 중, 실패, 없음, 있음
        ├── LoanItem.tsx          2뎁스  도메인 값을 화면의 말로
        ├── OpenLoanContext.tsx   목록 안에서만 쓰는 상태
        └── components/
            └── LoanCard.tsx      3뎁스  받은 것만 그리기
```

화면에 무엇이 있는지 궁금하면 1뎁스, 동작을 고치려면 2뎁스, 모양을 고치려면 3뎁스를 열어요. 대부분의 일은 2뎁스 안에서 끝나요.

이름이 비슷해서 헷갈릴 수 있어요. `src/domain`은 대출 규칙이고, 도메인 폴더(`src/ui/loan`)는 대출 화면 코드를 모아 둔 곳이에요.

## 상태는 쓰는 범위에 맞춰 둬요

| 상태 | 두는 곳 | 이유 |
| --- | --- | --- |
| 대출 목록 | React Query | 원본이 서버에 있어요. 캐시와 로딩을 맡겨요. |
| 고른 필터 | Jotai | 필터 영역이 쓰고 목록 영역이 읽어요. |
| 펼친 카드 | Context | 목록 안에서만 의미가 있어요. |

컴포넌트는 Jotai와 API를 직접 부르지 않고 `hooks/`를 거쳐요. 상태 라이브러리를 바꿀 때 컴포넌트를 건드리지 않으려고요.

## 규칙은 ESLint가 지켜요

`src/domain/loan.ts` 맨 위에 `import { getLoans } from "@/api/loan";`을 넣고 `npm run lint`를 돌리면 이렇게 나와요.

```txt
src/domain/loan.ts
  1:1  error  '@/api/loan' import is restricted from being used by a pattern.
              도메인은 아무 계층도 모르고, 리액트도 몰라야 해요
```

규칙은 `eslint.config.js`에 있어요. 규칙이 정말 막는지도 `tests/layers.test.ts`에서 테스트해요.

## 얻은 것과 포기한 것

| 고른 것 | 얻은 것 | 포기한 것 |
| --- | --- | --- |
| 서버 응답을 도메인 타입으로 변환 | 서버가 바뀌어도 한 파일만 고쳐요 | 필드 하나를 더할 때 응답 타입, 변환 함수, 도메인 타입을 다 고쳐요 |
| 도메인에서 리액트 빼기 | 규칙을 화면 없이 테스트해요 | 훅을 한 겹 더 거쳐요 |
| 3뎁스는 props만 받기 | Provider 없이 테스트하고 다시 써요 | 2뎁스가 넘길 props가 많아져요 |
| 목록 상태를 Context에 두기 | 상태가 목록 밖으로 새지 않아요 | 값이 바뀌면 그 Context를 쓰는 컴포넌트가 다 다시 그려져요 |
| ESLint로 import 막기 | 리뷰에서 사람이 찾지 않아도 돼요 | 경로 글자만 보는 규칙이라 폴더 이름을 바꾸면 규칙도 고쳐야 해요 |

이 화면 하나만 있는 앱이라면 이 구조는 과해요. 화면이 늘고 여러 명이 같이 고칠 때 값을 해요.

## 테스트

| 대상 | 종류 | 파일 |
| --- | --- | --- |
| 대출 규칙 | 단위 | `src/domain/loan.test.ts` |
| 응답 변환 | 단위 | `src/api/loan.test.ts` |
| 3뎁스 컴포넌트 | 단위 | `LoanCard.test.tsx` |
| 화면 전체 | 통합 | `src/ui/loan/index.test.tsx` |
| 의존성 규칙 | 린트 | `tests/layers.test.ts` |

## 이 레포에 대해

설계를 설명하려고 새로 만든 예시예요. 도서관, 책, 사람 이름은 모두 지어낸 것이고, 회사 코드는 들어 있지 않아요. 도메인 폴더, 3뎁스, 상태를 나누는 기준은 실무에서 팀과 정했던 방식을 따랐어요. 네 계층으로 나눈 폴더와 계층 방향을 막는 ESLint 규칙은 설명을 위해 이 레포에서 만든 거예요.
