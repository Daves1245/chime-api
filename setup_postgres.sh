#!/bin/bash

if id "postgres" &>/dev/null; then
    echo "user postgres exists"
else
    sudo useradd -r postgres
fi

read -s -p "postgres password: " PASSWORD
echo

sudo -u postgres psql -c "ALTER USER postgres PASSWORD '$PASSWORD';"

sudo -u postgres createdb chime

echo "DATABASE_URL=\"postgresql://postgres:$PASSWORD@localhost:5432/chime\""
