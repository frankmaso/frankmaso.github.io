#!/bin/bash
# Mette lo stesso numero di versione su tutti i file del gioco (index.html e import dei moduli),
# così dopo ogni aggiornamento il browser scarica i file nuovi invece di usare quelli in cache.
# Uso: ./versione.sh [cartella]   (predefinita: quella dello script)
D=${1:-$(dirname "$0")}; V=$(date +%Y%m%d%H%M)
sed -i -E "s#(src=\"js/main\.js)(\?v=[0-9]+)?\"#\1?v=$V\"#" "$D/index.html"
sed -i -E "s#(from '\./[A-Za-z]+\.js)(\?v=[0-9]+)?'#\1?v=$V'#g" "$D"/js/*.js
echo "versione $V"
