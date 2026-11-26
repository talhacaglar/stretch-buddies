import QtQuick
import Quickshell
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import qs.Ui as Ui
import "Art.js" as Art

// Popup for the bar button: the chosen character and its countdown, quick
// actions, and the settings (break interval, snooze, stretches per break,
// fullscreen deferral, bar countdown, character / random buddy, language).
// Settings are saved into this widget's shell.json entry through the host
// widget, which also forwards them to the service.
//
// The base type is qualified on purpose: an unqualified `Panel` could
// resolve to a sibling file of the same name in this plugin directory.
Ui.Panel {
  id: root
  moduleName: "io.github.talhacaglar.stretch-buddies"
  manageIpc: false

  property var anchorItem: null
  property var hostWidget: null
  readonly property var barIdentity: hostWidget || root
  readonly property var host: hostWidget

  readonly property color fg: root.bar ? root.bar.foreground : Commons.Color.foreground
  readonly property color dim: Qt.darker(fg, 1.5)
  readonly property color accent: Commons.Color.accent
  readonly property string fontFamily: root.bar ? root.bar.fontFamily : Style.font.family

  readonly property var strings: host ? host.strings : null
  readonly property string characterSetting: host ? host.characterSetting : "rigo"
  readonly property bool isRandom: characterSetting === "random"
  readonly property string characterId: host ? host.characterId : "rigo"
  readonly property var cast: Art.character(characterId)
  readonly property Item bodyItem: panelContent

  function t(key) { return strings ? strings.t(key) : "" }
  function num(n) { return strings ? strings.formatNumber(n) : String(n) }
  function minutes(n) { return strings ? strings.tn("panel.minutes", n).arg(root.num(n)) : "" }
  function dur(ms) {
    return typeof Style.duration === "function" ? Style.duration(ms) : (Style["reduceMotion"] === true ? 0 : ms)
  }

  function statusText() {
    if (!host || !host.state) return ""
    if (host.visiting) return t("panel.here")
    if (host.paused) return t("panel.paused")
    return strings.tn("panel.nextIn", host.remainingMinutes).arg(root.num(host.remainingMinutes))
  }

  function openFromHotkey() { root.controller.show() }
  function open() { openFromHotkey() }
  function close() { root.controller.hide() }
  function toggle() { root.opened ? root.close() : root.openFromHotkey() }

  function switchPanel(direction) {
    if (root.bar && typeof root.bar.switchPanelFrom === "function")
      return root.bar.switchPanelFrom(root.barIdentity, direction)
    return false
  }

  KeyboardPanel {
    id: panel
    anchorItem: root.anchorItem
    owner: root.barIdentity
    bar: root.bar
    open: root.opened
    centerOnBar: true
    focusTarget: keys
    contentWidth: panel.fittedContentWidth(Style.space(420))
    contentHeight: panel.fittedContentHeight(panelContent.implicitHeight)

    PanelKeyCatcher {
      id: keys
      anchors.fill: parent
      onCloseRequested: root.close()
      onTabRequested: function(direction) { root.switchPanel(direction) }
      onReturnRequested: if (host) { root.close(); host.stretchNow() }
      onTextKey: function(text) {
        if (!host) return
        if (text === "s") { root.close(); host.stretchNow() }
        else if (text === "p") host.togglePause()
        else if (text === "r") host.send(["reset"])
        else if (text === "m") host.saveSetting("character", root.isRandom ? root.characterId : "random")
        else if (text === "+" || text === "=") host.nudgeInterval(5)
        else if (text === "-") host.nudgeInterval(-5)
      }

      Flickable {
        id: scroller
        anchors.fill: parent
        contentWidth: width
        contentHeight: panelContent.implicitHeight
        clip: true
        boundsBehavior: Flickable.StopAtBounds
        interactive: contentHeight > height

        Column {
          id: panelContent
          width: scroller.width
          spacing: Style.space(12)

          // ---- Hero: the character, who it is and when it visits next.
          Item {
            width: parent.width
            height: heroSprite.height

            Rectangle {
              id: heroFrame
              x: Style.space(8)
              width: heroSprite.width + Style.space(12)
              height: heroSprite.height
              radius: Style.space(6)
              color: root.cast.portrait

              PixelSprite {
                id: heroSprite
                anchors.horizontalCenter: parent.horizontalCenter
                character: root.characterId
                unit: Math.max(2, Math.round(Style.space(3)))
                pose: host && host.visiting ? "cheer" : "idle"
                running: root.opened
              }
            }

            Column {
              anchors.left: heroFrame.right
              anchors.leftMargin: Style.space(16)
              anchors.right: parent.right
              anchors.rightMargin: Style.space(8)
              anchors.verticalCenter: parent.verticalCenter
              spacing: Style.space(6)

              Text {
                width: parent.width
                textFormat: Text.PlainText
                text: root.isRandom ? root.cast.name + " · 󰒝" : root.cast.name
                color: root.fg
                font.family: root.fontFamily
                font.pixelSize: Style.font.heading
                font.bold: true
                elide: Text.ElideRight
              }
              Text {
                width: parent.width
                textFormat: Text.PlainText
                text: root.t(root.characterId + ".tagline")
                color: root.dim
                font.family: root.fontFamily
                font.pixelSize: Style.font.bodySmall
                wrapMode: Text.WordWrap
              }
              Text {
                width: parent.width
                textFormat: Text.PlainText
                text: root.statusText()
                color: host && host.paused ? root.dim : root.accent
                font.family: root.fontFamily
                font.pixelSize: Style.font.title
                wrapMode: Text.WordWrap
              }
            }
          }

          Flow {
            id: castFlow
            x: Style.space(8)
            width: parent.width - Style.space(16)
            spacing: Style.space(8)

            Button {
              iconText: "󰐊"
              text: root.t("panel.stretchNow")
              bordered: true
              fontFamily: root.fontFamily
              onClicked: if (host) { root.close(); host.stretchNow() }
            }
            Button {
              iconText: host && host.paused ? "󰐊" : "󰏤"
              text: root.t(host && host.paused ? "panel.resume" : "panel.pause")
              bordered: true
              fontFamily: root.fontFamily
              onClicked: if (host) host.togglePause()
            }
            Button {
              iconText: "󰑐"
              text: root.t("panel.reset")
              bordered: true
              fontFamily: root.fontFamily
              onClicked: if (host) host.send(["reset"])
            }
          }

          Divider {}

          // ---- Timing & behaviour.
          Stepper {
            label: root.t("panel.interval")
            value: host ? host.intervalMinutes : 20
            display: root.minutes(value)
            step: 5
            minimum: 5
            maximum: 120
            onPicked: function(v) { if (host) host.saveSetting("intervalMinutes", v) }
          }
          Stepper {
            label: root.t("panel.snooze")
            value: host ? host.snoozeMinutes : 5
            display: root.minutes(value)
            step: 1
            minimum: 1
            maximum: 30
            onPicked: function(v) { if (host) host.saveSetting("snoozeMinutes", v) }
          }
          Stepper {
            label: root.t("panel.stretches")
            value: host ? host.exercisesPerBreak : 3
            display: root.num(value)
            step: 1
            minimum: 1
            maximum: 5
            onPicked: function(v) { if (host) host.saveSetting("exercisesPerBreak", v) }
          }
          SwitchRow {
            label: root.t("panel.deferFullscreen")
            checked: host ? host.deferOnFullscreen : true
            onToggled: if (host) host.saveSetting("deferOnFullscreen", !checked)
          }
          SwitchRow {
            label: root.t("panel.showCountdown")
            checked: host ? host.showCountdown : false
            onToggled: if (host) host.saveSetting("showCountdown", !checked)
          }

          Divider {}

          // ---- Character: Surprise mode chip + 4x3 grid of the 12 buddies.
          Item {
            width: parent.width
            height: randomChip.height

            SectionLabel {
              anchors.verticalCenter: parent.verticalCenter
              text: root.t("panel.character").toUpperCase()
            }

            Rectangle {
              id: randomChip
              anchors.right: parent.right
              anchors.rightMargin: Style.space(8)
              width: randomRow.implicitWidth + Style.space(18)
              height: randomRow.implicitHeight + Style.space(10)
              radius: Style.space(6)
              color: root.isRandom ? Util.alpha(root.accent, 0.20)
                : randomMouse.containsMouse ? Util.alpha(root.fg, 0.08) : "transparent"
              border.width: root.isRandom ? Math.max(1, Style.space(2)) : Math.max(1, Style.space(1))
              border.color: root.isRandom ? root.accent : Util.alpha(root.fg, 0.22)

              Row {
                id: randomRow
                anchors.centerIn: parent
                spacing: Style.space(6)

                Text {
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: "󰒝"
                  color: root.isRandom ? root.accent : root.fg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.body
                }
                Text {
                  anchors.verticalCenter: parent.verticalCenter
                  textFormat: Text.PlainText
                  text: root.t("panel.randomBuddy")
                  color: root.isRandom ? root.accent : root.fg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.bodySmall
                  font.bold: root.isRandom
                }
              }

              MouseArea {
                id: randomMouse
                anchors.fill: parent
                hoverEnabled: true
                cursorShape: Qt.PointingHandCursor
                onClicked: if (host) host.saveSetting("character", root.isRandom ? root.characterId : "random")
              }
            }
          }

          Flow {
            id: cardFlow
            x: Style.space(8)
            width: parent.width - Style.space(16)
            spacing: Style.space(8)

            Repeater {
              model: Art.ids

              Rectangle {
                id: card
                required property string modelData
                readonly property var who: Art.character(modelData)
                readonly property bool chosen: !root.isRandom && modelData === root.characterId
                readonly property bool upNext: root.isRandom && modelData === root.characterId

                width: Math.floor((cardFlow.width - 3 * cardFlow.spacing) / 4)
                height: cardColumn.implicitHeight + Style.space(10)
                radius: Style.space(6)
                color: chosen ? Util.alpha(root.accent, 0.18)
                  : upNext ? Util.alpha(root.accent, 0.08)
                  : cardMouse.containsMouse ? Util.alpha(root.fg, 0.08) : "transparent"
                border.width: chosen ? Math.max(1, Style.space(2)) : Math.max(1, Style.space(1))
                border.color: chosen || upNext ? root.accent : Util.alpha(root.fg, 0.2)

                Column {
                  id: cardColumn
                  width: parent.width
                  anchors.top: parent.top
                  anchors.topMargin: Style.space(5)
                  spacing: Style.space(4)

                  Rectangle {
                    anchors.horizontalCenter: parent.horizontalCenter
                    width: cardSprite.width + Style.space(6)
                    height: cardSprite.height
                    radius: Style.space(4)
                    color: card.who.portrait

                    PixelSprite {
                      id: cardSprite
                      anchors.horizontalCenter: parent.horizontalCenter
                      character: card.modelData
                      unit: Math.max(2, Math.round(Style.space(2)))
                      pose: card.chosen || card.upNext ? "talk" : "idle"
                      running: root.opened && (card.chosen || card.upNext || cardMouse.containsMouse)
                    }
                  }

                  Text {
                    width: parent.width - Style.space(6)
                    anchors.horizontalCenter: parent.horizontalCenter
                    horizontalAlignment: Text.AlignHCenter
                    elide: Text.ElideRight
                    textFormat: Text.PlainText
                    text: card.who.name
                    color: card.chosen ? root.accent : root.fg
                    font.family: root.fontFamily
                    font.pixelSize: Style.font.bodySmall
                    font.bold: card.chosen
                  }
                }

                MouseArea {
                  id: cardMouse
                  anchors.fill: parent
                  hoverEnabled: true
                  cursorShape: Qt.PointingHandCursor
                  onClicked: if (host) host.saveSetting("character", card.modelData)
                }
              }
            }
          }

          Divider {}

          // ---- Language: Omarchy's, or one of the shipped catalogs.
          Item {
            width: parent.width
            height: languagePicker.implicitHeight

            SectionLabel {
              anchors.verticalCenter: parent.verticalCenter
              text: root.t("panel.language").toUpperCase()
            }

            Dropdown {
              id: languagePicker
              anchors.right: parent.right
              anchors.rightMargin: Style.space(8)
              width: Style.space(200)
              showLabel: false
              fontFamily: root.fontFamily
              value: host ? host.languageSetting : "auto"
              options: [{ value: "auto", label: root.t("panel.languageAuto") }].concat(root.strings ? root.strings.languages : [])
              onChanged: function(value) { if (host) host.saveSetting("language", value) }
            }
          }
        }
      }
    }
  }

  component Divider: Rectangle {
    width: parent ? parent.width : 0
    height: Style.spacing.hairline
    color: root.fg
    opacity: 0.12
  }

  component SectionLabel: Text {
    x: Style.space(8)
    textFormat: Text.PlainText
    color: root.dim
    font.family: root.fontFamily
    font.pixelSize: Style.font.caption
    font.letterSpacing: 1
  }

  // A labelled on/off switch row that works on both Omarchy 4.0.5 and dev.
  component SwitchRow: Item {
    id: toggleRow
    property string label: ""
    property bool checked: false
    signal toggled()

    readonly property int trackH: Math.max(20, Style.space(22))
    readonly property int trackW: Math.round(trackH * 1.85)
    readonly property int knobSz: Math.max(12, Math.round(trackH * 0.72))
    readonly property int inset: Math.max(2, Math.round((trackH - knobSz) / 2))
    readonly property bool pill: Style["cornerRadius"] === undefined || Style.cornerRadius > 0

    width: parent ? parent.width : 0
    height: Math.max(trackH + Style.space(6), rowLabel.implicitHeight + Style.space(8))

    Text {
      id: rowLabel
      anchors.left: parent.left
      anchors.leftMargin: Style.space(8)
      anchors.right: switchTrack.left
      anchors.rightMargin: Style.space(12)
      anchors.verticalCenter: parent.verticalCenter
      textFormat: Text.PlainText
      text: toggleRow.label
      color: root.fg
      elide: Text.ElideRight
      font.family: root.fontFamily
      font.pixelSize: Style.font.body
    }

    Rectangle {
      id: switchTrack
      anchors.right: parent.right
      anchors.rightMargin: Style.space(8)
      anchors.verticalCenter: parent.verticalCenter
      width: toggleRow.trackW
      height: toggleRow.trackH
      radius: toggleRow.pill ? height / 2 : Style.space(2)
      color: toggleRow.checked ? Util.alpha(root.accent, 0.25)
        : switchMouse.containsMouse ? Util.alpha(root.fg, 0.12) : Util.alpha(root.fg, 0.06)
      border.width: Math.max(1, Style.space(1))
      border.color: toggleRow.checked ? root.accent : Util.alpha(root.fg, 0.25)

      Behavior on color { ColorAnimation { duration: root.dur(120) } }

      Rectangle {
        width: toggleRow.knobSz
        height: toggleRow.knobSz
        radius: toggleRow.pill ? height / 2 : Style.space(1)
        x: toggleRow.checked ? switchTrack.width - width - toggleRow.inset : toggleRow.inset
        anchors.verticalCenter: parent.verticalCenter
        color: toggleRow.checked ? root.accent : Qt.darker(root.fg, 1.25)

        Behavior on x { NumberAnimation { duration: root.dur(120); easing.type: Easing.OutCubic } }
        Behavior on color { ColorAnimation { duration: root.dur(120) } }
      }
    }

    MouseArea {
      id: switchMouse
      anchors.fill: parent
      hoverEnabled: true
      cursorShape: Qt.PointingHandCursor
      onClicked: toggleRow.toggled()
    }
  }

  // A labelled "− value +" row.
  component Stepper: Item {
    id: stepper
    property string label: ""
    property string display: ""
    property int value: 0
    property int step: 1
    property int minimum: 0
    property int maximum: 100
    signal picked(int value)

    width: parent ? parent.width : 0
    height: minus.implicitHeight

    Text {
      x: Style.space(8)
      anchors.verticalCenter: parent.verticalCenter
      textFormat: Text.PlainText
      text: stepper.label
      color: root.fg
      font.family: root.fontFamily
      font.pixelSize: Style.font.body
    }

    Row {
      anchors.right: parent.right
      anchors.rightMargin: Style.space(8)
      anchors.verticalCenter: parent.verticalCenter
      spacing: Style.space(6)

      Button {
        id: minus
        text: "−"
        bordered: true
        fontFamily: root.fontFamily
        opacity: stepper.value > stepper.minimum ? 1 : 0.4
        onClicked: if (stepper.value > stepper.minimum)
          stepper.picked(Math.max(stepper.minimum, stepper.value - stepper.step))
      }
      Text {
        width: Style.space(64)
        anchors.verticalCenter: parent.verticalCenter
        horizontalAlignment: Text.AlignHCenter
        textFormat: Text.PlainText
        text: stepper.display
        color: root.fg
        font.family: root.fontFamily
        font.pixelSize: Style.font.title
        font.bold: true
      }
      Button {
        text: "+"
        bordered: true
        fontFamily: root.fontFamily
        opacity: stepper.value < stepper.maximum ? 1 : 0.4
        onClicked: if (stepper.value < stepper.maximum)
          stepper.picked(Math.min(stepper.maximum, stepper.value + stepper.step))
      }
    }
  }
}
