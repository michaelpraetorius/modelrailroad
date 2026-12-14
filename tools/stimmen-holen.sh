#!/bin/bash
# Holt die Stimmen von Lokführer (David, der alte Erzähler) und Heizer nach public/klaenge/.
# Die Links von ElevenLabs gelten nur ein paar Stunden.
cd "$(dirname "$0")/../public"
mkdir -p klaenge && cd klaenge
# Was schon da ist, bleibt liegen: nichts wird zweimal geholt, und ein abgelaufener
# Link kann eine vorhandene Datei nie überschreiben.
FEHLT=0
hole() {
  if [ -s "$1.mp3" ]; then echo "  ✓ $1 (schon da)"; return; fi
  if curl -fsSL -o "$1.mp3.neu" "$2" && [ -s "$1.mp3.neu" ]; then mv "$1.mp3.neu" "$1.mp3"; echo "  ✓ $1"
  else rm -f "$1.mp3.neu"; echo "  ✗ $1 – Link abgelaufen, bitte Claude nach einem neuen fragen"; FEHLT=$((FEHLT+1)); fi
}
hole dialog-1-1 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/OV4hDrzBV3X82io1CLhl/lrhhAiXaF8VGYsld127W/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=2xuPBTTyfb8POvrIci67H60qN2c="
hole dialog-1-2 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/1snLa7FZKJAZJwhwBsGJ/OyUSa8APhnf5eBGDTJfJ/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=WoYWKWTPdyMk3Bzm_Gp3tXdJEng="
hole dialog-2-1 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/x8cR77Xazn7tgJNTg5uj/ZWe6Yjhgxc2mntADuI8o/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=PMOQ_EPfSm9-t9cMEtRKvLyLNME="
hole dialog-2-2 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/ZkatdaQc1y7s5nVSaKZE/bn8QXTRsZpVhYcZZy1kH/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=2KBba_EECVgVQzSl_qxsxaHSPeQ="
hole dialog-3-1 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/iB7HPBtLMA1Q8ULUdSqZ/SJBDuBmxsFUtcIA7YIAT/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=IO0lCyAX-IY4nwJ5Dyhfk_n-vKk="
hole dialog-3-2 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/GXutCaZyvLa8I1bJ19Mg/7aCHdJJtLuqm3jgzvIFm/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=rYX0wmIgiu0q3xt4gyMPc0jg16Q="
hole dialog-4-1 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/4RqB6tYJWoSMQIU2ZQep/yEJTl6yhxaxSkfJl0Jxd/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=zUI_aZVk1bV76oxQMOIdlRMkKZw="
hole dialog-4-2 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/KnIRBnhMGFM3Kt4TMA5I/PKxD0EghdYwFffXNlUDg/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=Yf09822fbe25X_NLbNSqaXyXw0A="
hole dialog-5-1 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/gIgwKveQKJRXFWGwioNE/3vO5hxv6mHa6g6dbByii/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=ybDLIFjytCy8WWHuK6OTsYRnczk="
hole dialog-5-2 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/1aSfzWQtkH3n1s4EUswF/6LzxcSuqoTKlnnp6khgu/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=_9AI3buvM7wvhliONZyMkfko3nw="
hole dialog-6-1 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/dYKGjVcK2oZSPLjyRR2q/73csoveW3KLpYzLGUHba/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=oQoQgsv34nPUBh2jgo2edV48JBY="
hole dialog-6-2 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/qCZCJE1L3T1hCzK3F7WU/eskW33U8tng6X9oeRbJz/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=2SyVS68R5l8n7KMT1ODdncy-rRk="
hole dialog-6-3 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/aPDSWT4NIrJWlWwewkK9/OpssM4YmxSNiTfqeJb6r/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=YzJgYoNGe0R3q3fQIpOCMItaQ1M="
hole runde-1 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/KK6yrKROF2HKAS4BogIq/Gj10rFByV2pLGZPOMnDg/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=sTd3cI8NhR8x0ytfm6EI0ZwJcbo="
hole runde-2 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/BiJPnpHK216MPz255gcm/Ux21bTkwCFZtg9xqLQFk/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=pin75HyDjMYyFsN_lp8uS50qgMQ="
hole flotter-1 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/8JqB9hWptocFtl3dLvix/CP5VJBRxh1fxsoi6NwFr/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=HqH1XMDYvZR7byh1y2QlbJ-iZa0="
hole flotter-2 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/4PXekE5qEKMFUM1BuMS6/Jkb3x49aoCvhhh8ifexI/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=_pWFjJ_YSgeYagF337y9EJF6_Pw="
hole geschenke-1 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/Exg6r1pWUphr9D8rauE5/3nA7PzdbR4XOEVJbeB4n/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=GYRbbne4KdufcS0tyCKvo71pzBk="
hole geschenke-2 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/KZSpTrzCjIJKlgmXc1ee/VXTKBSbrmILvLBbx2M3A/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=RzbEaiP9R-YFNc-6vx2nvc66v-g="
hole bahnhof-1 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/cY6iltaRWc7ayQxCtWC1/mLs1KLztQE3UROY909Xo/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=OADUn6UcxUAf60IOYkcX9vTLduU="
hole bahnhof-2 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/DUGGUApKe1Lcv6zrJ40G/1MAYZdJtzaCuSz60LZIP/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=DGha13_Uyw9p9F1q3dPJceavYdA="
# Neue Sätze ohne Namen (12.12., Heizer: Daniel, Lokführer: David)
hole dialog-1-2b "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/O2eyStJDfvoAWS2edLCi/bylr8Gqb5SA0WXz0F3uf/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=msXK3ELYEKcJ7Gm8vutYPI7D3xY="
hole dialog-4-1b "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/daHir1ly1z27J3Hec7v1/PWy4j6nzEopT00sRp65N/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=xbobxEHevI67HtjvZMJ3cSbsfQo="
hole dialog-4-2b "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/6if8z5tDoDo3cxgTh4M9/WFsBO3jZQY0CIkLUbHI0/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=dvwLFRrqnO663jwZdtnqTM2A-h4="
hole dialog-6-1b "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/ARIo6Dg4ey0Uzrsmauo6/nEyRdhvI0iWWM803pl0m/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=B385Tcmhx1yy90CUSooSLESfuWA="
hole dialog-6-3b "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/HfhDEXWyVOzTcIJZ6sE1/gpANoIrVShGMYdQRlmQw/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=VD1MY8ePgVXQbHXMy1hddHf1Azk="
hole flotter-2b "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/Ulukgfiri1O8NOIYvZn8/3PeOeQvXqVJCMCitYlO2/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=uL7WNilCVW0Gv2JHnAexLO8_UE8="
hole glocken-1 "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/0NIw87wAMFxGcRz6S6CP/PVvo9H6tut63xSHOjZOL/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=7MuJP15RHHxETGv-u_iRsrg8kAI="
# Winter-Geräusche (Schneesturm & Wind als Dauerschleife, Schlittenglöckchen)
hole wind "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/T7ZwYDnJ3h5eaIL8Nmo4/eKyrRuXW6Vi39SWxHpyY/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=5DJ_cTMFhvvHQ6MRhWUraIiQsD0="
hole gloeckchen "https://elevenlabsusercontent.com/database/workspace/970d8280bc7a443d817bca1e41299b12/content_generation/skyGd6Kivf7VjGudmhaQ/padOLtkqIVtvdGDJR7QD/content.mp3?Expires=1797087600&KeyName=assets-cdn-key-1&Signature=iivLjdFKoApJ_QS0gYXztHPHoUg="
echo "Stimmen und Geräusche: $(ls *.mp3 2>/dev/null | wc -l | tr -d ' ') in $(pwd)"
[ "$FEHLT" -gt 0 ] && echo "Es fehlen $FEHLT." || true
