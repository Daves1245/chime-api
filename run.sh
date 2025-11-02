#!/bin/bash

set -e

check_postgres_configured() {
    if sudo -u postgres psql -lqt | cut -d \| -f 1 | grep -qw chime; then
        return 0
    else
        return 1
    fi
}

setup_postgres_if_needed() {
    if id "postgres" &>/dev/null; then
        echo "user postgres exists"
    else
        sudo useradd -r postgres
    fi

    if check_postgres_configured; then
        echo "PostgreSQL chime database already configured, skipping setup"
        return 0
    fi

    echo "Setting up PostgreSQL database..."
    read -s -p "postgres password: " PASSWORD
    echo

    sudo -u postgres psql -c "ALTER USER postgres PASSWORD '$PASSWORD';"
    sudo -u postgres createdb chime

    echo "DATABASE_URL=\"postgresql://postgres:$PASSWORD@localhost:5432/chime\""
}

setup_local() {
    ./install_dependencies.sh
    echo ""
    echo "Setting up PostgreSQL..."
    setup_postgres_if_needed

    echo ""
    echo "Starting Cassandra..."
    cd cassandra && docker-compose up -d && cd ..

    echo ""
    echo "Installing npm dependencies..."
    npm i

    echo ""
    echo "Starting..."
    npm run start
}

setup_docker() {
    echo "Starting all services with Docker..."
    docker-compose up -d

    sleep 5

    echo "Creating databases..."
    docker-compose exec postgres createdb -U postgres chime || echo "PostgreSQL database might already exist"

    echo ""
    echo "Installing npm dependencies..."
    npm install

    echo ""
    echo "Starting the application..."
    npm run start
}

case "${1:-}" in
    "docker")
        setup_docker
        ;;
    "")
        setup_local
        ;;
    *)
        echo "Error: Unknown argument '$1'"
        echo ""
        exit 1
        ;;
esac
