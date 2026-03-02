#!/usr/bin/env bash

# 🚀 Setup Script pour le Component de Gestion Organisationnelle
# Ce script automatise l'intégration du component dans votre projet Angular

set -e

echo "╔════════════════════════════════════════════════════════════╗"
echo "║  Setup - Component de Gestion Organisationnelle v1.0.0     ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""

# Couleurs pour les messages
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Vérifier que nous sommes dans le bon répertoire
if [ ! -f "angular.json" ]; then
    echo -e "${RED}❌ angular.json non trouvé. Assurez-vous d'être à la racine du projet Angular.${NC}"
    exit 1
fi

echo -e "${BLUE}✓ Projet Angular détecté${NC}"
echo ""

# 1. Vérifier les dépendances
echo -e "${BLUE}📦 Vérification des dépendances...${NC}"

REQUIRED_PACKAGES=("primeng" "rxjs" "ngx-toastr")
MISSING_PACKAGES=()

for package in "${REQUIRED_PACKAGES[@]}"; do
    if ! npm list "$package" > /dev/null 2>&1; then
        MISSING_PACKAGES+=("$package")
    else
        echo -e "${GREEN}  ✓ $package${NC}"
    fi
done

if [ ${#MISSING_PACKAGES[@]} -gt 0 ]; then
    echo ""
    echo -e "${YELLOW}⚠️  Packages manquants : ${MISSING_PACKAGES[*]}${NC}"
    echo -e "${BLUE}Installation automatique des packages...${NC}"
    npm install ${MISSING_PACKAGES[@]}
    echo -e "${GREEN}✓ Packages installés${NC}"
else
    echo -e "${GREEN}✓ Toutes les dépendances sont présentes${NC}"
fi

echo ""

# 2. Vérifier la structure des répertoires
echo -e "${BLUE}📁 Vérification de la structure des répertoires...${NC}"

REQUIRED_DIRS=(
    "src/app/demo/components/organization"
    "src/app/demo/components/organization/services"
    "src/app/demo/components/organization/models"
    "src/app/demo/components/organization/tree-node"
    "src/app/demo/components/organization/equipe-members"
)

for dir in "${REQUIRED_DIRS[@]}"; do
    if [ ! -d "$dir" ]; then
        mkdir -p "$dir"
        echo -e "${GREEN}  ✓ Créé: $dir${NC}"
    else
        echo -e "${GREEN}  ✓ Existe: $dir${NC}"
    fi
done

echo ""

# 3. Lister les fichiers créés
echo -e "${BLUE}📄 Fichiers du component:${NC}"

FILES=(
    "src/app/demo/components/organization/organization-structure.component.ts"
    "src/app/demo/components/organization/organization-structure.component.html"
    "src/app/demo/components/organization/organization-structure.component.scss"
    "src/app/demo/components/organization/organization-structure.module.ts"
    "src/app/demo/components/organization/services/organization-structure.service.ts"
    "src/app/demo/components/organization/models/organization.models.ts"
    "src/app/demo/components/organization/tree-node/tree-node.component.ts"
    "src/app/demo/components/organization/tree-node/tree-node.component.html"
    "src/app/demo/components/organization/tree-node/tree-node.component.scss"
    "src/app/demo/components/organization/equipe-members/equipe-members.component.ts"
    "src/app/demo/components/organization/equipe-members/equipe-members.component.html"
    "src/app/demo/components/organization/equipe-members/equipe-members.component.scss"
)

MISSING_FILES=()
PRESENT_FILES=()

for file in "${FILES[@]}"; do
    if [ -f "$file" ]; then
        echo -e "${GREEN}  ✓ $file${NC}"
        PRESENT_FILES+=("$file")
    else
        echo -e "${RED}  ✗ MANQUANT: $file${NC}"
        MISSING_FILES+=("$file")
    fi
done

echo ""
echo -e "${BLUE}📊 Résumé des fichiers:${NC}"
echo -e "  ${GREEN}Présents: ${#PRESENT_FILES[@]}${NC}"
echo -e "  ${RED}Manquants: ${#MISSING_FILES[@]}${NC}"

echo ""

# 4. Vérifications optionnelles
echo -e "${BLUE}🔍 Vérifications supplémentaires:${NC}"

# Vérifier app.module.ts
if grep -q "OrganizationStructureModule" "src/app/app.module.ts" 2>/dev/null; then
    echo -e "${GREEN}  ✓ OrganizationStructureModule trouvé dans app.module.ts${NC}"
else
    echo -e "${YELLOW}  ⚠️  OrganizationStructureModule n'est pas importé dans app.module.ts${NC}"
    echo -e "    ${BLUE}→ À ajouter manuellement${NC}"
fi

# Vérifier app.component.html
if grep -q "app-organization-structure" "src/app/app.component.html" 2>/dev/null; then
    echo -e "${GREEN}  ✓ app-organization-structure trouvé dans app.component.html${NC}"
else
    echo -e "${YELLOW}  ⚠️  app-organization-structure ne se trouve pas dans app.component.html${NC}"
    echo -e "    ${BLUE}→ À ajouter manuellement${NC}"
fi

# Vérifier las styles globaux
if grep -q "@import.*organization" "src/styles.scss" 2>/dev/null || grep -q "@import.*organization" "src/styles.css" 2>/dev/null; then
    echo -e "${GREEN}  ✓ Styles importés globalement${NC}"
else
    echo -e "${YELLOW}  ⚠️  Styles ne sont pas importés globalement${NC}"
    echo -e "    ${BLUE}→ À ajouter manuellement dans styles.scss${NC}"
fi

echo ""

# 5. Afficher les instructions suivantes
echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}✓ Setup complété !${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"
echo ""

if [ ${#MISSING_FILES[@]} -eq 0 ]; then
    echo -e "${GREEN}Tous les fichiers sont présents.${NC}"
else
    echo -e "${YELLOW}⚠️  ${#MISSING_FILES[@]} fichier(s) manquant(s)${NC}"
fi

echo ""
echo -e "${BLUE}📝 Prochaines étapes:${NC}"
echo ""
echo "1. Importer le module dans app.module.ts:"
echo -e "   ${YELLOW}import { OrganizationStructureModule } from './demo/components/organization/organization-structure.module';${NC}"
echo ""
echo "2. Ajouter à la liste des imports:"
echo -e "   ${YELLOW}imports: [${NC}"
echo -e "   ${YELLOW}  ...${NC}"
echo -e "   ${YELLOW}  OrganizationStructureModule${NC}"
echo -e "   ${YELLOW}]${NC}"
echo ""
echo "3. Ajouter le component au template (app.component.html):"
echo -e "   ${YELLOW}<app-organization-structure></app-organization-structure>${NC}"
echo ""
echo "4. Configurer l'API (optionnel):"
echo -e "   ${YELLOW}Dans services/organization-structure.service.ts${NC}"
echo -e "   ${YELLOW}private apiUrl = '/votre_api_url';${NC}"
echo ""
echo "5. Lancer l'application:"
echo -e "   ${YELLOW}ng serve${NC}"
echo ""

echo -e "${BLUE}📖 Documentation:${NC}"
echo -e "   ${GREEN}→ Lisez QUICK_START.md pour démarrer rapidement${NC}"
echo -e "   ${GREEN}→ Lisez README.md pour la documentation complète${NC}"
echo -e "   ${GREEN}→ Lisez API_DOCUMENTATION.md pour spécifications API${NC}"
echo ""

echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}Enjoy! 🚀${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"
