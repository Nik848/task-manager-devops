# ==============================================================================
# Phase 8: Deploy Centralized Logging (Fluentd, Loki, Promtail)
# ==============================================================================
$ErrorActionPreference = "Stop"

# ── 1. Create logging namespace ─────────────────────────────────────────────
Write-Host ">>> [1/5] Creating logging namespace..." -ForegroundColor Cyan
kubectl apply -f "$PSScriptRoot\namespace.yaml"

# ── 2. Apply Fluentd ServiceAccount & RBAC ──────────────────────────────────
Write-Host ">>> [2/5] Applying Fluentd ServiceAccount & RBAC..." -ForegroundColor Cyan
kubectl apply -f "$PSScriptRoot\rbac.yaml"

# ── 3. Deploy Fluentd ConfigMap & DaemonSet ────────────────────────────────
Write-Host ">>> [3/5] Applying Fluentd ConfigMap & DaemonSet..." -ForegroundColor Cyan
kubectl apply -f "$PSScriptRoot\configmap.yaml"
kubectl apply -f "$PSScriptRoot\daemonset.yaml"

# ── 4. Deploy Loki & Promtail for Grafana Log Visualization ────────────────
Write-Host ">>> [4/5] Deploying Grafana Loki & Promtail for log streaming..." -ForegroundColor Cyan
kubectl apply -f "$PSScriptRoot\loki.yaml"
kubectl apply -f "$PSScriptRoot\promtail.yaml"

# ── 5. Wait for rollouts ───────────────────────────────────────────────────
Write-Host ">>> [5/5] Waiting for Logging workloads to become Ready..." -ForegroundColor Cyan
kubectl rollout status daemonset/fluentd -n logging --timeout=180s
kubectl rollout status deployment/loki -n logging --timeout=180s
kubectl rollout status daemonset/promtail -n logging --timeout=180s

Write-Host "`n=====================================================================" -ForegroundColor Green
Write-Host "  LOGGING STACK (FLUENTD + LOKI + PROMTAIL) DEPLOYED SUCCESSFULLY!" -ForegroundColor Green
Write-Host "=====================================================================" -ForegroundColor Green
Write-Host "`nTo inspect collected logs:"
Write-Host "  kubectl exec -n logging ds/fluentd -- ls -la /var/log/fluentd-central/application"
Write-Host "  Logs in Grafana: View live logs via Loki datasource at http://localhost:3001"
