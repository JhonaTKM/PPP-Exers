pipeline {
  agent any

  environment {
    APP_NAME = 'exers'
    VM_IP    = '192.168.18.17'     // IP de mi VM
    PATH     = "/usr/local/go/bin:${env.PATH}"
    CI       = '1'
  }

  options {
    timestamps()
    disableConcurrentBuilds()
  }

  stages {
    stage('Checkout') {
      steps { checkout scm }
    }

    stage('CI: Frontend') {
      steps { sh 'npm ci' }
    }

    stage('CI: Backend (vet, test, build)') {
      steps {
        sh '''
          cd server
          MAIN_DIR=$(dirname "$(find . -name main.go -not -path './vendor/*' | head -1)")
          echo "Paquete main detectado: $MAIN_DIR"
          go vet ./...
          go test ./...
          go build -o app "$MAIN_DIR"
        '''
      }
    }

    stage('Deploy DEV') {
      when { branch 'develop' }
      steps { script { deploy('dev', '3001', '3101', 'env-dev') } }
    }

    stage('Deploy QA') {
      when { branch 'develop' }
      steps { script { deploy('qa', '3002', '3102', 'env-qa') } }
    }

    stage('Validación QA') {
      when { branch 'develop' }
      steps {
        sh '''
          curl -fs http://localhost:3002/api/health
          curl -fs -o /dev/null http://localhost:3102
          echo "QA validado"
        '''
      }
    }

    stage('Publicar en rama qa') {
      when { branch 'develop' }
      steps {
        withCredentials([usernamePassword(credentialsId: 'github-token',
                         usernameVariable: 'GH_USER', passwordVariable: 'GH_TOKEN')]) {
          sh '''
            REPO=$(git config --get remote.origin.url)
            git push "https://${GH_USER}:${GH_TOKEN}@${REPO#https://}" HEAD:refs/heads/qa
          '''
        }
      }
    }

    stage('Aprobación PRODUCCIÓN') {
      when { branch 'develop' }
      steps {
        timeout(time: 2, unit: 'HOURS') {
          input message: '¿Aprobar despliegue a PRODUCCIÓN?', ok: 'Desplegar',
                submitter: 'prod1,Yayir'
        }
      }
    }

    stage('Deploy PROD') {
      when { branch 'develop' }
      steps { script { deploy('prod', '3003', '3103', 'env-prod') } }
    }
  }

    stage('Publicar en rama main') {
      when { branch 'develop' }
      steps {
        withCredentials([usernamePassword(credentialsId: 'github-token',
                         usernameVariable: 'GH_USER', passwordVariable: 'GH_TOKEN')]) {
          sh '''
            REPO=$(git config --get remote.origin.url)
            git push "https://${GH_USER}:${GH_TOKEN}@${REPO#https://}" HEAD:refs/heads/main
          '''
        }
      }
    }

  post {
    success { echo "Pipeline exitoso (${env.BRANCH_NAME})" }
    failure { echo "Pipeline fallido (${env.BRANCH_NAME})" }
  }
}

def deploy(String target, String apiPort, String webPort, String credId) {
  withCredentials([file(credentialsId: credId, variable: 'ENV_FILE')]) {
    withEnv(["TARGET=${target}", "API_PORT=${apiPort}", "WEB_PORT=${webPort}"]) {
      sh '''
        BASE=/opt/apps/$TARGET
        mkdir -p $BASE/api $BASE/web

        # ---------- Backend (Go) ----------
        pm2 delete ${APP_NAME}-api-$TARGET 2>/dev/null || true
        cp server/app $BASE/api/app
        rm -f $BASE/api/.env
        sed -e 's/\\r$//' -e '1s/^\\xEF\\xBB\\xBF//' "$ENV_FILE" > $BASE/api/.env
        chmod 600 $BASE/api/.env
        (
          cd $BASE/api
          set -a; . ./.env; set +a
          pm2 start ./app --name ${APP_NAME}-api-$TARGET --interpreter none
        )

        # ---------- Frontend web (Expo) ----------
        EXPO_PUBLIC_API_URL=http://$VM_IP:$API_PORT/api npx expo export --platform web
        rm -rf $BASE/web/*
        cp -r dist/* $BASE/web/
        pm2 delete ${APP_NAME}-web-$TARGET 2>/dev/null || true
        pm2 serve $BASE/web $WEB_PORT --name ${APP_NAME}-web-$TARGET --spa
        pm2 save

        # ---------- Verificación ----------
        for i in 1 2 3 4 5 6 7 8 9 10; do
          if curl -fs http://localhost:$API_PORT/api/health > /dev/null; then
            echo "API $TARGET OK en puerto $API_PORT"; exit 0
          fi
          sleep 2
        done
        echo "La API de $TARGET no respondió en /api/health"
        pm2 logs ${APP_NAME}-api-$TARGET --lines 30 --nostream
        exit 1
      '''
    }
  }
}