# 시간 블록 — 5단계 시간 설계 시스템

## Replit 배포 (가장 쉬움)

1. [replit.com](https://replit.com)에서 **Create Repl** 클릭
2. **Import from GitHub** 또는 **Upload folder** 선택
3. 이 폴더 전체를 업로드
4. Replit이 자동으로 감지하지만, 안 되면 Shell에서:
   ```
   npm install
   npm run dev
   ```
5. 우측 상단 **Deploy** 버튼으로 배포
6. 생성된 URL을 폰 브라우저에서 열고 **홈 화면에 추가**

## Vercel 배포

1. 이 폴더를 GitHub 리포지토리에 push
2. [vercel.com](https://vercel.com)에서 GitHub 연결
3. 해당 리포 선택 → **Deploy**
4. 자동으로 Vite를 감지하고 빌드합니다

## 로컬 실행

```bash
npm install
npm run dev
```

브라우저에서 `http://localhost:3000` 접속

## 폰에서 앱처럼 쓰기

배포된 URL을 모바일 브라우저로 접속 후:
- **iOS**: Safari → 공유 버튼 → "홈 화면에 추가"
- **Android**: Chrome → 메뉴(⋮) → "홈 화면에 추가"

## 데이터 저장

localStorage를 사용합니다. 브라우저 데이터를 지우지 않는 한 유지됩니다.
같은 기기의 같은 브라우저에서만 데이터가 공유됩니다.
