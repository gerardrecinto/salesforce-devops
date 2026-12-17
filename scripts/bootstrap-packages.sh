#!/usr/bin/env bash
# One time: register the two unlocked packages in the Dev Hub and add their aliases to sfdx-project.json.
# "sf package create" also rewrites packageDirectories (drops dependencies, resets names),
# so keep a copy and put everything back except the new packageAliases.
# If a create fails, restore with: cp .sf/sfdx-project.orig.json sfdx-project.json
# Usage: scripts/bootstrap-packages.sh <dev-hub-alias>
set -euo pipefail
HUB="${1:?dev hub alias required}"
cd "$(dirname "$0")/.."

mkdir -p .sf && cp sfdx-project.json .sf/sfdx-project.orig.json
sf package create --name account-health-core --package-type Unlocked --path core --no-namespace --target-dev-hub "$HUB"
sf package create --name account-health-ui --package-type Unlocked --path ui --no-namespace --target-dev-hub "$HUB"

node -e "
const fs = require('node:fs');
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const project = read('.sf/sfdx-project.orig.json');
project.packageAliases = read('sfdx-project.json').packageAliases;
fs.writeFileSync('sfdx-project.json', JSON.stringify(project, null, 2) + '\n');
"
rm .sf/sfdx-project.orig.json
