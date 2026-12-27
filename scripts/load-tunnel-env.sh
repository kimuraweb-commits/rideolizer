#!/bin/bash
# Betölti a tunnelhez kellő env kulcsokat .env / .env.local fájlból.
# A már beállított környezeti változókat nem írja felül.

_rideolizer_export_env_file() {
  local file="$1"
  [ -f "$file" ] || return 0
  local line key val
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%$'\r'}"
    case "$line" in
      ''|\#*) continue ;;
    esac
    case "$line" in
      *=*) ;;
      *) continue ;;
    esac
    key="${line%%=*}"
    val="${line#*=}"
    key="${key%"${key##*[![:space:]]}"}"
    key="${key#"${key%%[![:space:]]*}"}"
    case "$key" in
      SSH_PASSWORD|RACKHOST_SSH_USER|RACKHOST_SSH_HOST) ;;
      *) continue ;;
    esac
    if [ -n "${!key:-}" ]; then
      continue
    fi
    if [[ "$val" == \"*\" && "$val" == *\" ]]; then
      val="${val:1:${#val}-2}"
    elif [[ "$val" == \'*\' && "$val" == *\' ]]; then
      val="${val:1:${#val}-2}"
    fi
    export "$key=$val"
  done < "$file"
}

_rideolizer_export_env_file ".env"
_rideolizer_export_env_file ".env.local"
