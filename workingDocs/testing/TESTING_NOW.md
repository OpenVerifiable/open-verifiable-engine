
╔══════════════════════════════════════════════════════════════════╗
║              ✅ READY FOR MANUAL TESTING ✅                       ║
╚══════════════════════════════════════════════════════════════════╝

ALL SERVICES ARE RUNNING AND READY FOR YOU TO TEST!

🌐 OPEN IN YOUR BROWSER:
═══════════════════════════════════════════════════════════════════

1. FRONTEND (Main UI):
   👉 http://localhost:5173
   
   What to do:
   • Drag and drop an image file (JPG, PNG)
   • Watch the progress bar
   • See the trust score and flags
   • Click "View Permalink" to see verification

2. API DOCUMENTATION:
   👉 http://localhost:3000/docs
   
   Explore the Swagger UI with all endpoints

3. LOGTO ADMIN (Optional - for authentication testing):
   👉 http://localhost:3002
   
   One-time setup (5 min):
   • Click "Applications" → "Create Application"
   • Choose "Single Page App"
   • Name it "PUT"
   • Add redirect URI: http://localhost:5173/auth/callback
   • Save and copy the App ID
   • Create file: apps/put-web/.env.local
     VITE_LOGTO_APP_ID=<paste-app-id-here>
   • Restart frontend: ctrl+C then pnpm dev

4. STUDIO API:
   👉 http://localhost:3003
   
   View available credential endpoints

═══════════════════════════════════════════════════════════════════

🧪 QUICK UPLOAD TEST:
═══════════════════════════════════════════════════════════════════

Via cURL:
  # Create test image
  echo -n -e '\x89PNG\r\n\x1a\n' > test.png
  
  # Upload
  curl -X POST http://localhost:3000/ingest \
    -F "file=@test.png" | jq .

Via UI:
  1. Open http://localhost:5173
  2. Drag any image from your computer
  3. See the result!

═══════════════════════════════════════════════════════════════════

📊 RUNNING SERVICES:
═══════════════════════════════════════════════════════════════════
  Port 3000:  ✅ API Server (Open Verifiable Engine)
  Port 3001:  ✅ Logto (User Auth)
  Port 3002:  ✅ Logto Admin
  Port 3003:  ✅ Cheqd Studio (VC Issuer)
  Port 5173:  ✅ Frontend UI
  Port 5432:  ✅ Postgres
  Port 8333:  ✅ SeaweedFS S3
  Port 9333:  ✅ SeaweedFS Master

═══════════════════════════════════════════════════════════════════

💡 TIPS:
═══════════════════════════════════════════════════════════════════
• Start with anonymous upload (no auth needed)
• Files must be images (JPG, PNG, GIF, WebP)
• Max size: 100MB
• Check Swagger docs to see all API options
• For auth testing, configure Logto first (see step 3)

═══════════════════════════════════════════════════════════════════
🎉 Everything is ready! Go test it! 🎉
═══════════════════════════════════════════════════════════════════

