#!/usr/bin/env bash
# Autoriza a GitHub Actions a publicar el panel en Cloud Run, sin claves guardadas.
# Se ejecuta una vez en Cloud Shell; repetirlo no duplica nada.
# Uso: bash scripts/setup-github-deploy.sh
set -euo pipefail

PROJECT=ormeprassig-public
PROJECT_NUMBER=525513661085
REGION=us-central1
SERVICE=omp-admin-portal
OPERATIONS_ROLE=runOperationsReader
DEPLOYER="omp-admin-deployer@$PROJECT.iam.gserviceaccount.com"
POOL=github
PROVIDER=repo-admin-omp
REPOSITORY_ID=1251791878 # Marcor360/repo-admin-omp
WORKFLOW=.github/workflows/admin-web-validate.yml

export CLOUDSDK_CORE_PROJECT="$PROJECT" CLOUDSDK_CORE_DISABLE_PROMPTS=1

trap 'echo "DETENIDO en la línea $LINENO. Copia este mensaje y el error de arriba." >&2' ERR

retry() {
  for _ in {1..6}; do
    "$@" && return
    sleep 10
  done
  return 1
}

[ "$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')" = "$PROJECT_NUMBER" ]
runtime="$(gcloud run services describe "$SERVICE" --region "$REGION" --format='value(spec.template.spec.serviceAccountName)')"
[ -n "$runtime" ]

echo "1/4 Activar las API"
gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com \
  run.googleapis.com artifactregistry.googleapis.com

echo "2/4 Repositorio de imágenes (conserva las 5 últimas)"
gcloud artifacts repositories describe "$SERVICE" --location "$REGION" >/dev/null 2>&1 ||
  gcloud artifacts repositories create "$SERVICE" --location "$REGION" --repository-format docker
policy="$(mktemp)"
cat >"$policy" <<'JSON'
[
  { "name": "borrar-antiguas", "action": { "type": "Delete" }, "condition": { "tagState": "any" } },
  { "name": "conservar-5", "action": { "type": "Keep" }, "mostRecentVersions": { "keepCount": 5 } }
]
JSON
gcloud artifacts repositories set-cleanup-policies "$SERVICE" --location "$REGION" \
  --policy "$policy" --no-dry-run --format none
rm -f "$policy"

echo "3/4 Cuenta que publica, con permisos mínimos"
gcloud iam service-accounts describe "$DEPLOYER" >/dev/null 2>&1 ||
  gcloud iam service-accounts create "${DEPLOYER%%@*}" --display-name "Publica el panel desde GitHub"
retry gcloud artifacts repositories add-iam-policy-binding "$SERVICE" --location "$REGION" \
  --member "serviceAccount:$DEPLOYER" --role roles/artifactregistry.writer --format none
retry gcloud run services add-iam-policy-binding "$SERVICE" --region "$REGION" \
  --member "serviceAccount:$DEPLOYER" --role roles/run.developer --format none
# gcloud espera el resultado en una operación del proyecto, fuera del servicio.
gcloud iam roles describe "$OPERATIONS_ROLE" --project "$PROJECT" >/dev/null 2>&1 ||
  gcloud iam roles create "$OPERATIONS_ROLE" --project "$PROJECT" \
    --title "Leer operaciones de Cloud Run" --permissions run.operations.get --format none
retry gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$DEPLOYER" \
  --role "projects/$PROJECT/roles/$OPERATIONS_ROLE" --condition None --format none
retry gcloud iam service-accounts add-iam-policy-binding "$runtime" \
  --member "serviceAccount:$DEPLOYER" --role roles/iam.serviceAccountUser --format none

echo "4/4 Confianza con GitHub: solo este flujo, en main"
gcloud iam workload-identity-pools describe "$POOL" --location global >/dev/null 2>&1 ||
  gcloud iam workload-identity-pools create "$POOL" --location global --display-name "GitHub Actions"
gcloud iam workload-identity-pools providers describe "$PROVIDER" \
  --location global --workload-identity-pool "$POOL" >/dev/null 2>&1 ||
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" \
    --location global --workload-identity-pool "$POOL" \
    --issuer-uri https://token.actions.githubusercontent.com \
    --attribute-mapping "google.subject=assertion.sub,attribute.repository_id=assertion.repository_id" \
    --attribute-condition "assertion.repository_id == '$REPOSITORY_ID' && assertion.event_name == 'push' && assertion.workflow_ref.endsWith('/$WORKFLOW@refs/heads/main')"
retry gcloud iam service-accounts add-iam-policy-binding "$DEPLOYER" \
  --member "principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/$POOL/attribute.repository_id/$REPOSITORY_ID" \
  --role roles/iam.workloadIdentityUser --format none

echo "LISTO: GitHub ya puede publicar el panel."
