<script setup>
import { onMounted } from 'vue'
import { initGame } from './game.js'

onMounted(initGame)
</script>

<template>
  <div id="wrap">
    <canvas id="game" width="800" height="360"></canvas>

    <div id="menu" class="screen">
      <h1>🏃 Прыгун и птицы</h1>
      <p class="sub">Прыгай через кусты, уворачивайся от птиц</p>
      <div class="menuBtns">
        <button id="btnPlay">▶ Играть</button>
        <button id="btnQuests" class="alt">📜 Квесты</button>
        <button id="btnAch" class="alt">🏆 Достижения</button>
        <button id="btnSkin" class="alt">🎨 Персонаж</button>
        <button id="btnBots" class="alt">🤖 Боты: 3</button>
        <button id="btnReset" class="danger">🗑 Сбросить прогресс</button>
      </div>
    </div>

    <div id="ach" class="screen hidden">
      <h2>🏆 Достижения <span id="achCount"></span></h2>
      <div id="achList"></div>
      <button id="btnBack" class="alt">← Назад</button>
    </div>

    <div id="quests" class="screen hidden">
      <h2>📜 Квесты · <span class="stars">⭐ <span id="stars">0</span></span></h2>
      <p class="sub">Выполняй задания и получай звёзды. Кнопка 🔄 заменяет квест за 1 ⭐</p>
      <div id="questList"></div>
      <button id="btnBack2" class="alt">← Назад</button>
    </div>

    <div id="skin" class="screen hidden">
      <div class="skinRow">
        <canvas id="editor" width="192" height="240"></canvas>
        <div class="skinCtl">
          <b>🎨 Редактор персонажа</b>
          <div class="row">
            <button id="modeStick" class="mini">🧍 Человечек</button>
            <button id="modePixel" class="mini">🖌 Рисунок</button>
          </div>

          <div id="panelStick">
            <div class="row">
              <label>Тело <input type="color" id="cBody"></label>
              <label>Голова <input type="color" id="cHead"></label>
              <button id="btnRandom" class="mini alt">🎲 Случайно</button>
            </div>
            <p class="sub" style="margin-top:8px">Покрась человечка в любые цвета. Хочешь нарисовать себя или любого
              героя? Нажми «🖌 Рисунок».</p>
          </div>

          <div id="panelPixel" class="hidden">
            <div class="row" id="toolRow">
              <button class="mini" data-tool="pen">✏️ Рисовать</button>
              <button class="mini" data-tool="erase">🧽 Ластик</button>
              <button class="mini" data-tool="fill">🪣 Заливка</button>
              <button class="mini" data-tool="pick">💧 Пипетка</button>
              <button id="btnClear" class="mini danger">🗑 Очистить</button>
            </div>
            <div class="row" style="margin-top:8px"><input type="color" id="cCur"><span id="palette"
                class="palette"></span></div>
            <div class="row" id="presetRow" style="margin-top:8px"><small>Шаблоны:</small></div>
            <div class="row" id="partsRow" style="margin-top:8px"></div>
          </div>

          <button id="btnBack3" class="alt mini">← Назад</button>
        </div>
      </div>
    </div>

    <div id="over" class="screen hidden">
      <h2>Игра окончена</h2>
      <div id="overInfo"></div>
      <button id="btnAgain">↻ Заново</button>
      <button id="btnMenu" class="alt">☰ В меню</button>
    </div>

    <div id="toast"></div>
  </div>
</template>
