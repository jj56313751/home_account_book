#!/bin/bash
# 批量部署所有云函数到微信云开发环境
# 使用前需先执行：npm install -g @cloudbase/cli && tcb login

set -e

ENV_ID="cloud1-d2grsk1u83955b69a"
FUNCTIONS_DIR="cloudfunctions"

echo "开始批量部署云函数到环境: $ENV_ID"
echo "----------------------------------------"

# tcb fn deploy --all 会自动扫描 cloudbaserc.json 或当前目录下的 cloudfunctions
# 这里逐个部署，便于看到每个函数的部署结果
for dir in "$FUNCTIONS_DIR"/*/; do
  name=$(basename "$dir")
  echo ""
  echo ">>> 正在部署: $name"
  tcb fn deploy "$name" -e "$ENV_ID" --force
  echo ">>> $name 部署完成"
done

echo ""
echo "----------------------------------------"
echo "全部云函数部署完成"
