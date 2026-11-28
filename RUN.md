# 🚀 How to Run the Task Management DevOps Project

This guide provides the complete, step-by-step instructions to run and demonstrate the entire **Task Management DevOps Capstone** project on Windows 11.

---

## Step 0: Prerequisites Checklist

1. **Start Docker Desktop**:
   - Open **Docker Desktop** from the Start Menu or Desktop.
   - Go to **Settings (Gear icon)** ➔ **Kubernetes** ➔ Ensure **"Enable Kubernetes"** is checked.
   - Wait until both the Docker engine and Kubernetes cluster icons in the bottom-left turn **Green**.
2. **Open PowerShell in the Project Directory**:
   ```powershell
   cd "C:\Users\nik84\OneDrive\Desktop\task-manager-devops"
   ```

---

## Step 1: Run the Application Locally (Docker Compose)

*Use this to quickly test the application in isolated Docker containers without Kubernetes.*

1. **Start the multi-container stack**:
   ```powershell
   docker compose up -d
   ```
2. **Access the application**:
   - **Frontend Web UI**: [http://localhost:8080](http://localhost:8080)
   - **Backend API**: [http://localhost:3000](http://localhost:3000)
   - **Health Check**: [http://localhost:3000/health](http://localhost:3000/health)
3. **To stop Docker Compose**:
   ```powershell
   docker compose down
   ```

---

## Step 2: Run the Production Application on Kubernetes (Capstone Core)

*Use this to deploy the full cloud-native production cluster in the `task-manager` namespace.*

1. **Deploy all Kubernetes workloads with one script**:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\k8s\deploy.ps1
   ```
2. **Access the live application**:
   - Open **[http://localhost](http://localhost)** (Port 80 via `frontend-service` LoadBalancer).
   - Sign up a new account, log in, create tasks, edit priorities, and mark them complete.
3. **Check pod status**:
   ```powershell
   kubectl get pods,svc -n task-manager
   ```

---

## Step 3: Demonstrate Zero-Downtime Blue-Green Deployment

*Show how traffic is switched between version 1 (Blue) and version 2 (Green) with zero downtime.*

1. **Check current active version** (defaults to Blue `v1.0.1`):
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\k8s\blue-green.ps1 -Action status
   ```
2. **Switch live traffic to Green (`v2.0.0-green`)**:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\k8s\blue-green.ps1 -Action switch-green
   ```
   *(Refresh [http://localhost](http://localhost) — traffic has cut over with 0 dropped connections).*
3. **Roll back instantly to Blue (`v1.0.1`)**:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\k8s\blue-green.ps1 -Action rollback-blue
   ```

---

## Step 4: Run the CI/CD Pipeline & Security Tools

### A. Jenkins Automation Server (CI/CD)
1. **Start Jenkins**:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\jenkins\setup-jenkins.ps1
   ```
2. **Open Jenkins UI**: [http://localhost:8085](http://localhost:8085)
3. Open job **`task-manager-cicd`** and click **"Build Now"** to watch the automated 9-stage pipeline execute (Lint, SonarQube, Test, Docker build, Trivy scan, package).

### B. SonarQube (Static Code Analysis)
1. **Start SonarQube**:
   ```powershell
   docker compose -f security/docker-compose.sonarqube.yml up -d
   ```
2. **Open SonarQube UI**: [http://localhost:9000](http://localhost:9000) (User: `admin` / Password: `SonarCapstone2026!Secure` or `admin`).

---

## Step 5: Run Observability & Centralized Logging

### A. Prometheus & Grafana (Metrics)
1. **Deploy the monitoring stack**:
   ```powershell
   $env:GRAFANA_ADMIN_PASSWORD = "YourStrongPasswordHere!"
   powershell -ExecutionPolicy Bypass -File .\monitoring\deploy.ps1
   ```
2. **Port-forward and open Grafana**:
   ```powershell
   kubectl port-forward svc/grafana-service 3001:3000 -n monitoring
   ```
   - Open: [http://localhost:3001](http://localhost:3001) (User: `admin` / Password: `$env:GRAFANA_ADMIN_PASSWORD`).
   - Navigate to: **Dashboards ➔ Task Manager ➔ Task Management System — Operations Overview** to see real-time CPU, RAM, throughput, and pod readiness panels.
3. **(Optional) Open Prometheus directly**:
   ```powershell
   kubectl port-forward svc/prometheus-service 9090:9090 -n monitoring
   ```
   - Open: [http://localhost:9090](http://localhost:9090)

### B. Fluentd (Centralized Logging)
1. **Deploy the logging DaemonSet**:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\logging\deploy.ps1
   ```
2. **Inspect parsed application logs**:
   ```powershell
   kubectl exec -n logging ds/fluentd -- ls -la /var/log/fluentd-central/application
   ```

---

## Step 6: Run GitOps with ArgoCD

1. **Deploy ArgoCD**:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\gitops\setup-argocd.ps1
   ```
2. **Access ArgoCD Web UI**:
   ```powershell
   kubectl port-forward svc/argocd-server 8084:443 -n argocd
   ```
   - Open: [https://localhost:8084](https://localhost:8084) (accept self-signed TLS warning).
   - **Username**: `admin`
   - **Password**: Run this command to view the generated password:
     ```powershell
     [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String((kubectl get secret argocd-initial-admin-secret -n argocd -o jsonpath="{.data.password}")))
     ```
   - You will see application `task-manager-gitops` in **`Synced`** and **`Healthy`** state.

---

## Step 7: How to Check System Health at a Glance

Run these two commands anytime to verify the entire system:

```powershell
# 1. Check all Kubernetes pods across all namespaces
kubectl get pods -A

# 2. Check all background Docker containers
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
```
