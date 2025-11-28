#!/bin/bash

# Simple wrapper to start everything
# Use this until ove CLI is fully stable

cd "$(dirname "$0")"

echo "🚀 Starting Open Verifiable Engine"
echo ""

# Clean old processes
echo "Cleaning up old processes..."
lsof -ti:3000 | xargs kill -9 2>/dev/null || true
lsof -ti:5173 | xargs kill -9 2>/dev/null || true
sleep 2

# Start Docker
echo "Starting Docker services..."
ove start --infra
sleep 3

# Start backend in background
echo ""
echo "Starting backend..."
cd apps/server-cloud
npm run dev > ../../backend.log 2>&1 &
BACKEND_PID=$!
cd ../..
sleep 3
echo "✓ Backend running at http://localhost:3000 (PID: $BACKEND_PID)"

# Start frontend in background
echo ""
echo "Starting frontend..."
cd apps/put-web  
npm run dev > ../../frontend.log 2>&1 &
FRONTEND_PID=$!
cd ../..
sleep 2
echo "✓ Frontend running at http://localhost:5173 (PID: $FRONTEND_PID)"

echo ""
echo "═══════════════════════════════════════════════════════════════"
echo "✨ Open Verifiable Engine is running!"
echo "═══════════════════════════════════════════════════════════════"
echo ""
echo "🌐 Frontend:  http://localhost:5173"
echo "📡 Backend:   http://localhost:3000"
echo "📚 API Docs:  http://localhost:3000/docs"
echo ""
echo "🔑 Credentials: $(ove config --show-password | grep Password | awk '{print $2}')"
echo ""
echo "PIDs saved to .server-pids"
echo "$BACKEND_PID" > .server-pids
echo "$FRONTEND_PID" >> .server-pids
echo ""
echo "To stop: kill \$(cat .server-pids)"
echo ""
echo "Logs:"
echo "  Backend:  tail -f backend.log"
echo "  Frontend: tail -f frontend.log"
echo ""

