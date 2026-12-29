# Blessed — приватный клиент для Minecraft 26.3

Лаунчер и релизы клиента **Blessed** для Minecraft **26.3** (Fabric 0.20.1).

## Скачать

Актуальные файлы — в разделе [Releases](../../releases/latest):

| Файл | Что это |
| --- | --- |
| `Blessed-26.3-beta.zip` | Лаунчер + манифест + обложка (рекомендуется). Распакуйте и запустите `BlessedLauncher.exe`. |
| `blessed-1.0.jar` | Клиент отдельно (203 МБ). Лаунчер скачивает его сам при первом запуске. |
| `update.json` | Манифест автообновления. |
| `art-1.0.jpg` | Обложка версии. |

Прямые ссылки:

- https://github.com/sedove2017-glitch/blessed-client/releases/latest/download/Blessed-26.3-beta.zip
- https://github.com/sedove2017-glitch/blessed-client/releases/latest/download/blessed-1.0.jar
- https://github.com/sedove2017-glitch/blessed-client/releases/latest/download/update.json

## Сайт и ключи

Сайт с описанием, загрузкой лаунчера и покупкой ключей:

**https://blessed-client.pages.dev**

Ключ имеет формат `BLESSED-XXXX-XXXX-XXXX`, привязывается к одному ПК (HWID) и активируется в лаунчере вместе с ником. Срок подписки стартует с первой активации.

## Как запустить

1. Скачайте `Blessed-26.3-beta.zip` и распакуйте в отдельную папку.
2. Установите **Java 25**, если её ещё нет.
3. Запустите `BlessedLauncher.exe`, введите ключ и ник, нажмите «Активировать».
4. Нажмите «Запустить» — лаунчер скачает клиент, Fabric и файлы Minecraft 26.3 и запустит игру.

Требования: Windows 10/11 x64, Java 25, около 1–2 ГБ свободного места и доступ к серверам Mojang / Fabric.

## Автообновление и проверка целостности

Лаунчер проверяет `update.json` из последнего релиза на GitHub и скачивает `blessed-1.0.jar`, сверяя SHA-256:

```
ac88785891efa5d6bd3a9eafd20d947a60f466be16181710bf2fb78a578af4e6  blessed-1.0.jar
```

## Что внутри клиента

- меню, AltManager, ClickGUI, HUD;
- боевые модули: KillAura, TriggerBot, ElytraTarget, Neural-ротация;
- графика и оптимизация;
- пользовательские скрипты на Kotlin;
- защита классов (расшифровка в памяти при запуске).

---

© 2026 Blessed. Не связан с Mojang Studios или Microsoft.
