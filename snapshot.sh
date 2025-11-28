#!/bin/bash

# --- Configuration ---
OUTPUT_FILE="copy.txt"

# Ignore these directories entirely (tree + content both)
IGNORE_DIRS="node_modules|dist|.git|.vscode|logs|data|package-lock.json|snapshot.sh|copy.txt"

# --- Cleanup + Header ---
echo "// ----- GENERATED PROJECT SNAPSHOT -----" > "$OUTPUT_FILE"
echo "// Timestamp: $(date)" >> "$OUTPUT_FILE"
echo "" >> "$OUTPUT_FILE"

# -----------------------------------------------------------
# 1. DIRECTORY STRUCTURE
# -----------------------------------------------------------
echo "// ----- DIRECTORY STRUCTURE (Clean: Backend + Frontend) -----" >> "$OUTPUT_FILE"
echo "" >> "$OUTPUT_FILE"

# Show backend + frontend folder structure (excluding heavy dirs)
tree -a -I "$IGNORE_DIRS" -F --noreport \
    | grep -v -E '(\/\.|\.env|\.DS_Store)' \
    >> "$OUTPUT_FILE"

echo "" >> "$OUTPUT_FILE"
echo "// ------------------------------------" >> "$OUTPUT_FILE"
echo "" >> "$OUTPUT_FILE"


# -----------------------------------------------------------
# 2. FILE CONTENTS DUMP (Backend + Frontend)
# -----------------------------------------------------------

echo "// ----- FILE CONTENTS (Backend + Frontend) -----" >> "$OUTPUT_FILE"
echo "" >> "$OUTPUT_FILE"

# Find files EXCEPT ignored directories
find . -type f \
    -not -path "*/node_modules/*" \
    -not -path "*/dist/*" \
    -not -path "*/logs/*" \
    -not -path "*/data/*" \
    -not -path "*/.git/*" \
    -not -name "package-lock.json" \
    -not -name "yarn.lock" \
    -not -name "copy.txt" \
    -not -name "snapshot.sh" \
    -not -name ".DS_Store" \
    -print0 | \
while IFS= read -r -d $'\0' file; do

    echo "" >> "$OUTPUT_FILE"
    echo "// ------------------------------------" >> "$OUTPUT_FILE"
    echo "// ----- START FILE: ${file#./} -----" >> "$OUTPUT_FILE"
    echo "// ------------------------------------" >> "$OUTPUT_FILE"

    # Print file content
    cat "$file" >> "$OUTPUT_FILE"

    echo "" >> "$OUTPUT_FILE"
    echo "// ----- END FILE: ${file#./} -----" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"

done

echo "" >> "$OUTPUT_FILE"
echo "// ----- END OF GENERATED SNAPSHOT -----" >> "$OUTPUT_FILE"

echo "✅ Project snapshot saved to copy.txt"

chmod +x snapshot.sh
