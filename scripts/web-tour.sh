#!/bin/sh
# Site and dashboard in parallel: web-tour.sh width height [--dark]
. .local/ids; U=http://localhost:3000
node scripts/tour.mjs --base $U --w $1 --h $2 $3 --as none --tag site / /pricing /safety /privacy /waitlist /login &
node scripts/tour.mjs --base $U --w $1 --h $2 $3 --sign /login --tag app /app /app/calendar /app/documents /app/expenses /app/messages &
node scripts/tour.mjs --base $U --w $1 --h $2 $3 --sign /login --tag app /app/pickups /app/family /app/notices /app/plan /app/settings /app/children/$A &
wait
