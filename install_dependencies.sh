#!/bin/bash

set -e

echo "checking system dependencies..."

# Function to check if a command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Function to install PostgreSQL
install_postgres() {
    if command_exists psql; then
        echo "postgresql already installed"
        psql --version
        return 0
    fi

    echo "installing PostgreSQL..."

    sudo apt install -y postgresql postgresql-contrib
    sudo systemctl enable postgresql
    sudo systemctl start postgresql

    echo "postgres installed"
}

install_docker() {
    if command_exists docker; then
        echo "docker already installed"
        docker --version
        return 0
    fi

    echo "installing Docker..."

    curl -fsSL https://get.docker.com -o get-docker.sh
    sudo sh get-docker.sh
    rm get-docker.sh

    sudo usermod -aG docker "$USER"

    sudo systemctl enable docker
    sudo systemctl start docker

    echo "docker installation completed"
    echo "Note: You may need to log out and back in for docker group permissions to take effect"
}

install_docker_compose() {
    if command_exists docker-compose; then
        echo "docker compose already installed"
        docker-compose --version
        return 0
    fi

    echo "installing docker compose..."

    sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
    sudo chmod +x /usr/local/bin/docker-compose

    if [ ! -f "/usr/bin/docker-compose" ]; then
        sudo ln -s /usr/local/bin/docker-compose /usr/bin/docker-compose
    fi

    echo "docker compose installed"
}

install_nodejs() {
    if command_exists node && command_exists npm; then
        echo "node and npm already installed"
        node --version
        npm --version
        return 0
    fi

    echo "installing node and npm..."

    curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
    sudo apt-get install -y nodejs

    echo "node and npm installed"
}

main() {
    sudo apt update
    sudo apt upgrade -y

    install_nodejs
    install_postgres
    install_docker
    install_docker_compose

    echo ""
    echo "All dependencies installed"
    echo ""
    echo "Summary:"
    echo "   postgres: $(command_exists psql && echo "Installed" || echo "Failed")"
    echo "   docker: $(command_exists docker && echo "Installed" || echo "Failed")"
    echo "   docker compose: $(command_exists docker-compose && echo "Installed" || echo "Failed")"
    echo "   node: $(command_exists node && echo "Installed" || echo "Failed")"
    echo ""
    echo "You can now run:"
    echo "   ./run.sh        (for native development)"
    echo "   ./run.sh docker (for docker development)"

    # Check if user needs to log out for Docker group
    if ! docker ps >/dev/null 2>&1; then
        echo ""
        echo "Note: You may need to log out and back in for Docker to work without sudo"
    fi
}

# Run main function
main
