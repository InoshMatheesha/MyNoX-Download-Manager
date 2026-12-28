//! The update window (Help → Check for updates, and by itself when the automatic check finds a
//! new version). One window of one size for the whole way: MyNoX's icon in a ring while it
//! looks, the new version's notes, then the update as a journey of four stops (download, verify,
//! install, restart) whose rail fills as it goes; and, in the updated copy, what is new.
//!
//! What moves is eased towards what is so (the bytes come in steps of 150 ms), a frame at a
//! time, and nothing asks for frames once it has settled. With Windows' animations off it is
//! simply where it belongs.

use std::time::{Duration, Instant};

use egui::{Color32, FontFamily, FontId, Painter, Pos2, Rect, Stroke, Ui, pos2, vec2};

use crate::dialogs::{Outcome, window};
use crate::glass::{self, Ink};
use crate::help::{Found, Release, Slot, VERSION, check, plain_notes};
use crate::update::{Job, News, Next};
use crate::winui::{self, ButtonKind};

const W: f32 = 520.0;
const H: f32 = 372.0;
const MARGIN: f32 = 24.0;
/// The ring: in the middle of the window, and beside the headline when there are notes.
const RING_MID: (f32, f32, f32) = (W / 2.0, 126.0, 58.0);
const RING_SIDE: (f32, f32, f32) = (62.0, 60.0, 34.0);
/// How much higher the ring and its headline stand over the rail.
const RAIL_LIFT: f32 = 26.0;
/// The setup asks MyNoX to close as soon as it is ready; without a word from it in this long
/// MyNoX closes by itself (a setup run as another user can't reach this copy).
const SETUP_ASKS_WITHIN: Duration = Duration::from_secs(10);

/// The four stops of an update, in order.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Stop {
    Download,
    Verify,
    Install,
    Restart,
}

impl Stop {
    const ALL: [Stop; 4] = [Stop::Download, Stop::Verify, Stop::Install, Stop::Restart];

    fn label(self) -> &'static str {
        crate::i18n::t(match self {
            Stop::Download => "Download",
            Stop::Verify => "Verify",
            // i18n: verb: the update window's third step, under a dot on its progress line (Download, Verify, Install, Restart MyNoX): put the new version in place
            Stop::Install => crate::i18n::mark("Install"),
            Stop::Restart => "Restart MyNoX",
        })
    }

    /// How much of the rail (0 to 1) is behind it once under way: the download fills its own
    /// stretch as it comes, a stop without a measure of its own rests half-way to the next.
    fn reach(self, downloaded: f32) -> f32 {
        let third = 1.0 / 3.0;
        match self {
            Stop::Download => downloaded.clamp(0.0, 1.0) * third,
            Stop::Verify => 1.5 * third,
            Stop::Install => 2.5 * third,
            Stop::Restart => 1.0,
        }
    }
}

/// `now` moved towards `to` by `dt` seconds at `rate` (per second): quick at first, then slower,
/// the same at any frame rate; there once it is close enough to look it.
fn ease(now: f32, to: f32, dt: f32, rate: f32) -> f32 {
    let next = now + (to - now) * (1.0 - (-rate * dt).exp());
    if (next - to).abs() < 0.002 { to } else { next }
}

/// What the window is about at the moment.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Scene {
    Checking,
    Latest,
    CheckFailed,
    Newer,
    Working(Stop),
    Failed,
    /// Handed to the system's package installer.
    Opened,
    /// The updated copy's first word.
    Updated,
}

impl Scene {
    /// The ring beside the headline, with the notes under them.
    fn beside(self, notes: bool) -> bool {
        self == Scene::Newer || (self == Scene::Updated && notes)
    }
}

/// Where everything is on its way to where it belongs.
struct Motion {
    /// The last frame, in the context's time.
    last: Option<f64>,
    /// 0: the ring in the middle; 1: beside the headline.
    side: f32,
    /// How far the headline (and what is under it) has come in since the scene changed.
    fresh: f32,
    scene: Option<Scene>,
    /// The rail and its stops, there or not.
    rail: f32,
    /// How much of the rail is filled, and of the ring.
    reach: f32,
    ring: f32,
    /// The download's speed (bytes a second), evened out, and what it is measured from.
    speed: f64,
    mark: (f64, u64),
}

impl Default for Motion {
    fn default() -> Self {
        Motion {
            last: None,
            side: 0.0,
            fresh: 0.0,
            scene: None,
            rail: 0.0,
            reach: 0.0,
            ring: 0.0,
            speed: 0.0,
            mark: (0.0, 0),
        }
    }
}

impl Motion {
    /// A frame at `now` (seconds). Returns whether anything still moves.
    fn step(&mut self, now: f64, scene: Scene, beside: bool, downloaded: f32, still: bool) -> bool {
        let first = self.last.is_none();
        let dt = self.last.map_or(0.0, |t| (now - t).clamp(0.0, 0.1)) as f32;
        self.last = Some(now);
        // Another stop of the same journey keeps the rail and the ring where they are.
        let working = matches!(scene, Scene::Working(_));
        if self.scene != Some(scene) {
            let was_working = matches!(self.scene, Some(Scene::Working(_)));
            if working && !was_working {
                self.reach = 0.0;
                self.ring = 0.0;
                self.speed = 0.0;
                self.mark = (now, 0);
            }
            self.scene = Some(scene);
            self.fresh = 0.0;
        }
        let side = f32::from(beside);
        let rail = f32::from(working);
        let reach = match scene {
            Scene::Working(stop) => stop.reach(downloaded),
            _ => self.reach,
        };
        let ring = match scene {
            Scene::Working(Stop::Download) => downloaded,
            Scene::Checking => 0.0,
            _ => 1.0,
        };
        if still {
            (self.side, self.fresh, self.rail) = (side, 1.0, rail);
            (self.reach, self.ring) = (reach, ring);
            return false;
        }
        // Opened by the automatic check: the notes are there from the first frame.
        if first {
            self.side = side;
        }
        self.side = ease(self.side, side, dt, 9.0);
        self.fresh = ease(self.fresh, 1.0, dt, 8.0);
        self.rail = ease(self.rail, rail, dt, 9.0);
        self.reach = ease(self.reach, reach, dt, 9.0);
        self.ring = ease(self.ring, ring, dt, 9.0);
        self.side != side
            || self.fresh != 1.0
            || self.rail != rail
            || self.reach != reach
            || self.ring != ring
    }

    /// `got` bytes are here at `now`: the speed, taken over at least a third of a second.
    fn measure(&mut self, now: f64, got: u64) {
        let (then, had) = self.mark;
        let secs = now - then;
        if had == 0 || got < had {
            // The first bytes (or a resumed file's): counted from here.
            if got > 0 {
                self.mark = (now, got);
            }
        } else if secs >= 0.35 {
            let rate = (got - had) as f64 / secs;
            self.speed = if self.speed <= 0.0 {
                rate
            } else {
                self.speed * 0.7 + rate * 0.3
            };
            self.mark = (now, got);
        }
    }
}

/// The window.
pub struct Updates {
    slot: Option<Slot>,
    result: Option<Result<Found, String>>,
    /// This copy was just started by an update.
    news: Option<News>,
    /// Update now: the release file on its way (crate::update).
    job: Option<Job>,
    /// The Windows setup, started; it closes MyNoX when it is ready.
    setup: Option<(std::process::Child, Instant)>,
    /// What Update now came to, when it didn't close MyNoX.
    status: Option<Status>,
    /// Update now pressed by a test (`/show update-now`, feature `test-update`).
    press: bool,
    motion: Motion,
}

#[derive(Clone, Debug)]
enum Status {
    Failed(String),
    /// A .deb or .rpm, opened in the system's package installer.
    Opened,
}

impl Updates {
    fn new(slot: Option<Slot>, result: Option<Result<Found, String>>, news: Option<News>) -> Self {
        Updates {
            slot,
            result,
            news,
            job: None,
            setup: None,
            status: None,
            press: false,
            motion: Motion::default(),
        }
    }

    pub fn check(rt: &tokio::runtime::Handle, ctx: &egui::Context) -> Self {
        Self::new(Some(check(rt, ctx)), None, None)
    }

    /// The automatic check found `release`.
    pub fn found(release: Release) -> Self {
        Self::new(None, Some(Ok(Found::Newer(release))), None)
    }

    /// The first window of a copy an update started: what it is now, and what is new.
    pub fn updated(news: News) -> Self {
        Self::new(None, None, Some(news))
    }

    /// Update now, as if pressed (`/show update-now`: Update now's end-to-end tests).
    #[cfg(feature = "test-update")]
    pub fn press_update_now(&mut self) {
        self.press = true;
    }

    fn scene(&self) -> Scene {
        if self.setup.is_some() {
            return Scene::Working(Stop::Restart);
        }
        if let Some(job) = &self.job {
            use std::sync::atomic::Ordering::Relaxed;
            return Scene::Working(if job.installing() {
                Stop::Install
            } else if job.progress.checking.load(Relaxed) {
                Stop::Verify
            } else {
                Stop::Download
            });
        }
        match (&self.status, &self.result) {
            (Some(Status::Failed(_)), _) => Scene::Failed,
            (Some(Status::Opened), _) => Scene::Opened,
            _ if self.news.is_some() => Scene::Updated,
            (None, None) => Scene::Checking,
            (None, Some(Ok(Found::Latest))) => Scene::Latest,
            (None, Some(Ok(Found::Newer(_)))) => Scene::Newer,
            (None, Some(Err(_))) => Scene::CheckFailed,
        }
    }

    /// What came in from the background since the last frame. True: the new copy is starting,
    /// MyNoX closes for it.
    fn take_in(&mut self) -> bool {
        if let Some(r) = self.slot.as_ref().and_then(|s| s.lock().unwrap().take()) {
            self.result = Some(r);
            self.slot = None;
        }
        // The release file arrived (checked) and is in place (on the job's thread): what starts
        // it is started here, so a window closed meanwhile starts nothing.
        if let Some(res) = self.job.as_ref().and_then(Job::result) {
            self.job = None;
            match res {
                Ok(Next::Restart(mut cmd)) => match cmd.spawn() {
                    Ok(_) => return true,
                    Err(e) => self.status = Some(Status::Failed(e.to_string())),
                },
                Ok(Next::Setup(mut cmd)) => match cmd.spawn() {
                    Ok(child) => self.setup = Some((child, Instant::now())),
                    Err(e) => self.status = Some(Status::Failed(e.to_string())),
                },
                Ok(Next::Opened) => self.status = Some(Status::Opened),
                Err(e) => self.status = Some(Status::Failed(e)),
            }
        }
        if let Some((child, since)) = &mut self.setup {
            match child.try_wait() {
                // Ended with MyNoX still here: it replaced nothing (the administrator's
                // permission refused, say).
                Ok(Some(code)) => {
                    self.setup = None;
                    self.status = Some(Status::Failed(code.to_string()));
                }
                Ok(None) if since.elapsed() < SETUP_ASKS_WITHIN => {}
                Ok(None) | Err(_) => return true,
            }
        }
        false
    }

    /// `weekly`: the automatic check (its switch is here, under the answer). `Done(true)`:
    /// the update is going in place, MyNoX closes for it (and starts again).
    pub fn show(
        &mut self,
        ctx: &egui::Context,
        rt: &tokio::runtime::Handle,
        weekly: &mut bool,
    ) -> Outcome<bool> {
        if self.take_in() {
            return Outcome::Done(true);
        }
        window(
            ctx,
            "updates",
            "Check for updates",
            [W, H],
            false,
            winui::BG(),
            |ui, o| self.body(ui, o, rt, weekly),
        )
    }

    fn body(
        &mut self,
        ui: &mut Ui,
        o: Pos2,
        rt: &tokio::runtime::Handle,
        weekly: &mut bool,
    ) -> Outcome<bool> {
        use std::sync::atomic::Ordering::Relaxed;
        let scene = self.scene();
        let release = match &self.result {
            Some(Ok(Found::Newer(r))) => Some(r.clone()),
            _ => None,
        };
        let notes = match (&self.news, &release) {
            (Some(n), _) => plain_notes(&n.notes),
            (None, Some(r)) => plain_notes(&r.notes),
            _ => String::new(),
        };
        let has_notes = !notes.trim().is_empty();
        let (got, total) = self.job.as_ref().map_or((0, 0), |j| {
            (j.progress.got.load(Relaxed), j.progress.total.load(Relaxed))
        });
        let downloaded = if total > 0 {
            got as f32 / total as f32
        } else {
            0.0
        };
        let now = ui.input(|i| i.time);
        if scene == Scene::Working(Stop::Download) {
            self.motion.measure(now, got);
        }
        let still = !animations();
        let moving = self
            .motion
            .step(now, scene, scene.beside(has_notes), downloaded, still);
        if still {
            // Without animations the numbers still count.
            if matches!(scene, Scene::Working(_)) {
                ui.ctx().request_repaint_after(Duration::from_millis(250));
            }
        } else if moving || matches!(scene, Scene::Working(_) | Scene::Checking) {
            ui.ctx().request_repaint();
        }

        let p = ui.painter().clone();
        let k = Ink::now();
        if glass::on() {
            glass::backdrop(&p, Rect::from_min_size(o, vec2(W, H)), now);
        }
        self.ring(ui, &p, o, scene, if still { 0.0 } else { now }, &k);
        self.headline(ui, &p, o, scene, release.as_ref(), (got, total), &k);
        if self.motion.rail > 0.01 {
            self.rail(&p, o, scene, if still { 0.5 } else { now }, &k);
        }
        // The notes come in as the ring goes aside.
        let shown = ((self.motion.side - 0.45) / 0.55).clamp(0.0, 1.0);
        if has_notes && shown > 0.0 {
            notes_card(ui, o, &notes, shown, &k);
        }
        self.footer(ui, o, scene, release.as_ref(), rt, weekly)
    }

    /// MyNoX's icon in its ring (the share downloaded in its place while it downloads).
    fn ring(&self, ui: &Ui, p: &Painter, o: Pos2, scene: Scene, t: f64, k: &Ink) {
        let c = crate::theme::colors();
        let m = &self.motion;
        let mix = |a: f32, b: f32| a + (b - a) * m.side;
        let center = pos2(
            o.x + mix(RING_MID.0, RING_SIDE.0),
            o.y + mix(RING_MID.1 - RAIL_LIFT * m.rail, RING_SIDE.1),
        );
        let radius = mix(RING_MID.2, RING_SIDE.2);
        let thick = mix(6.0, 4.0);
        let ink = match scene {
            Scene::Latest | Scene::Updated => c.success,
            Scene::Failed | Scene::CheckFailed => c.error,
            _ => k.accent,
        };
        let track = k.text.gamma_multiply(if k.dark { 0.12 } else { 0.10 });
        glass::soft_disc(
            p,
            center,
            radius - 8.0,
            0.0,
            30.0,
            ink.gamma_multiply(if k.dark { 0.22 } else { 0.16 }),
        );
        // Under way with nothing to measure: an arc that runs round.
        let runs = matches!(
            scene,
            Scene::Checking | Scene::Working(Stop::Verify | Stop::Install | Stop::Restart)
        );
        glass::ring(
            p,
            center,
            radius,
            thick,
            (!runs).then_some(m.ring),
            t,
            track,
            ink,
        );
        if scene == Scene::Working(Stop::Download) {
            let size = 25.0;
            glass::text_mid(
                p,
                number(size),
                center.x,
                center.y + size * 0.35,
                &crate::i18n::percent(f64::from(m.ring), 0),
                k.text,
            );
        } else {
            let side = radius * 1.02;
            egui::Image::from_bytes(
                "bytes://mynox-128.png",
                include_bytes!("../assets/icons/app/mynox-128.png"),
            )
            .paint_at(
                ui,
                winui::rect(Rect::from_center_size(center, vec2(side, side))),
            );
        }
        // The answer, as a badge on the ring.
        let badge = match scene {
            Scene::Latest | Scene::Updated => Some(true),
            Scene::Failed | Scene::CheckFailed => Some(false),
            _ => None,
        };
        if let Some(good) = badge {
            let at = center + vec2(radius, radius) * std::f32::consts::FRAC_1_SQRT_2;
            let r = mix(14.0, 10.0) * (0.6 + 0.4 * m.fresh);
            let at = glass::at(at.x, at.y);
            p.circle_filled(at, r + 3.0, c.window);
            p.circle_filled(at, r, ink);
            let s = Stroke::new(r * 0.2, c.window);
            let line = |a: (f32, f32), b: (f32, f32)| {
                p.line_segment([at + vec2(a.0, a.1) * r, at + vec2(b.0, b.1) * r], s);
            };
            if good {
                line((-0.42, 0.02), (-0.1, 0.34));
                line((-0.1, 0.34), (0.44, -0.3));
            } else {
                line((0.0, -0.48), (0.0, 0.12));
                p.circle_filled(at + vec2(0.0, 0.42) * r, r * 0.13, c.window);
            }
        }
    }

    /// The headline and the line under it: centred under the ring, or beside it over the notes.
    #[allow(clippy::too_many_arguments)]
    fn headline(
        &self,
        ui: &Ui,
        p: &Painter,
        o: Pos2,
        scene: Scene,
        release: Option<&Release>,
        (got, total): (u64, u64),
        k: &Ink,
    ) {
        let m = &self.motion;
        let mut p = p.clone();
        let beside = m.side > 0.5;
        // Out of the ring's way while it moves: the words come once it is nearly there.
        let there = if beside { m.side } else { 1.0 - m.side };
        p.multiply_opacity(m.fresh * ((there - 0.8) / 0.2).clamp(0.0, 1.0));
        let mynox = |v: &str| format!("MyNoX Download Manager {v}");
        let version = |v: &str| {
            crate::i18n::fmt(
                crate::i18n::t("You have version {version}."),
                &[("version", v)],
            )
        };
        let latest = || {
            crate::i18n::fmt(
                crate::i18n::t(
                    "You have the latest version of MyNoX Download Manager ({version}).",
                ),
                &[("version", VERSION)],
            )
        };
        // The headline, and a line about it.
        let (head, line) = match scene {
            Scene::Checking => (
                crate::i18n::t("Checking for updates...").to_owned(),
                version(VERSION),
            ),
            Scene::Latest => (mynox(VERSION), latest()),
            Scene::CheckFailed => {
                let why = match &self.result {
                    Some(Err(e)) => e.as_str(),
                    _ => "",
                };
                (
                    crate::i18n::t("Check for updates").to_owned(),
                    crate::i18n::fmt(
                        crate::i18n::t("Updates could not be checked: {error}"),
                        &[("error", why)],
                    ),
                )
            }
            Scene::Newer => (
                mynox(release.map_or("", |r| r.version.as_str())),
                if managed() {
                    crate::i18n::fmt(
                        // i18n: Check for updates, under the new version's line, when MyNoX was installed by the Linux system's package manager (pacman, ...), which MyNoX can't update itself
                        crate::i18n::t(
                            "You have version {version}, from your system's package manager: update it there.",
                        ),
                        &[("version", VERSION)],
                    )
                } else {
                    String::new()
                },
            ),
            Scene::Working(stop) => match stop {
                Stop::Download => (
                    crate::i18n::fmt(
                        // i18n: Check for updates, while Update now downloads; {percent} like "42%" (left out where the window shows it on its own)
                        crate::i18n::t("Downloading the update... {percent}"),
                        &[("percent", "")],
                    )
                    .trim()
                    .to_owned(),
                    self.numbers(got, total),
                ),
                Stop::Verify => (
                    crate::i18n::t("Verifying...").to_owned(),
                    crate::model::size3(total),
                ),
                // i18n: Check for updates, after Update now downloaded it: unpacking and putting the new version in place
                Stop::Install => (
                    crate::i18n::t("Installing the update...").to_owned(),
                    // i18n: the update window, while the new version is put in place: MyNoX's windows close and the new version opens, with nothing to do for the user
                    crate::i18n::t("MyNoX closes for a moment and opens again by itself.")
                        .to_owned(),
                ),
                Stop::Restart => (
                    crate::i18n::t("Installing the update...").to_owned(),
                    crate::i18n::t("MyNoX closes for a moment and opens again by itself.")
                        .to_owned(),
                ),
            },
            Scene::Failed => {
                let why = match &self.status {
                    Some(Status::Failed(e)) => e.as_str(),
                    _ => "",
                };
                (
                    mynox(release.map_or("", |r| r.version.as_str())),
                    crate::i18n::fmt(
                        crate::i18n::t("The update couldn't be installed: {error}"),
                        &[("error", why)],
                    ),
                )
            }
            Scene::Opened => (
                mynox(release.map_or("", |r| r.version.as_str())),
                crate::i18n::t("The update is open in your system's package installer.").to_owned(),
            ),
            Scene::Updated => (
                // i18n: the headline of the window a new version opens with, right after it was installed
                crate::i18n::t("MyNoX is updated").to_owned(),
                latest(),
            ),
        };
        let right = o.x + W - MARGIN;
        let top = o.y;
        if beside {
            let x = o.x + 116.0;
            let f = glass::fit(&p, heading, 19.0, 13.0, &head, right - x);
            let shown = winui::ellipsize(&p, &f, &head, right - x);
            glass::text(&p, f, x, top + 54.0, &shown, k.text);
            // From the version you have to the new one.
            let steps = match scene {
                Scene::Newer if line.is_empty() => {
                    release.map(|r| (VERSION, r.version.as_str(), r.date.as_str()))
                }
                Scene::Updated => self
                    .news
                    .as_ref()
                    .filter(|n| !n.from.is_empty())
                    .map(|n| (n.from.as_str(), n.version.as_str(), "")),
                _ => None,
            };
            let read = match (scene, release) {
                (Scene::Newer, Some(r)) => crate::i18n::fmt(
                    crate::i18n::t(
                        "MyNoX Download Manager {version} is available (released {date}).",
                    ),
                    &[("version", &r.version), ("date", &r.date)],
                ),
                _ => format!("{head}. {line}"),
            };
            if let Some((from, to, date)) = steps {
                version_steps(&p, x, top + 68.0, from, to, date, k);
            } else {
                let f = body_font(12.5);
                let shown = winui::ellipsize(&p, &f, &line, right - x);
                glass::text(&p, f, x, top + 78.0, &shown, k.muted);
            }
            let rc = Rect::from_min_max(pos2(x, top + 32.0), pos2(right, top + 92.0));
            winui::readable(ui, winui::rect(rc), "update-headline", &read);
        } else {
            // It settles into place from a little below.
            let y = top + 224.0 - RAIL_LIFT * m.rail + (1.0 - m.fresh) * 6.0;
            let mid = o.x + W / 2.0;
            let room = W - 2.0 * MARGIN;
            let f = glass::fit(&p, heading, 20.0, 13.0, &head, room);
            glass::text_mid(&p, f, mid, y, &head, k.text);
            let f = body_font(12.5);
            for (i, l) in winui::fit_lines(&p, f.clone(), &line, room - 24.0)
                .iter()
                .take(2)
                .enumerate()
            {
                let l = winui::ellipsize(&p, &f, l, room);
                glass::text_mid(&p, f.clone(), mid, y + 24.0 + i as f32 * 18.0, &l, k.muted);
            }
            let rc = Rect::from_min_max(pos2(o.x + MARGIN, y - 20.0), pos2(right, y + 50.0));
            let rc = winui::rect(rc);
            winui::readable(ui, rc, "update-headline", &format!("{head} {line}"));
            if matches!(scene, Scene::Failed | Scene::CheckFailed) {
                winui::full_on_hover(ui, rc, "update-error", &line);
            }
        }
    }

    /// The download in numbers: what is here of how much, how fast, how long still.
    fn numbers(&self, got: u64, total: u64) -> String {
        use crate::model::{rate, size3, time};
        if total == 0 {
            return String::new();
        }
        let mut parts = vec![format!("{} / {}", size3(got), size3(total))];
        let speed = self.motion.speed;
        if speed > 1.0 {
            parts.push(rate(speed));
            parts.push(time(total.saturating_sub(got) as f64 / speed));
        }
        parts.join("  \u{00b7}  ")
    }

    /// The journey: four stops on a rail that fills from one to the next.
    fn rail(&self, p: &Painter, o: Pos2, scene: Scene, t: f64, k: &Ink) {
        let c = crate::theme::colors();
        let mut p = p.clone();
        p.multiply_opacity(self.motion.rail);
        let y = o.y + 274.0;
        let (a, b) = (o.x + 76.0, o.x + W - 76.0);
        let at = |f: f32| a + (b - a) * f;
        let bar = |from: f32, to: f32| {
            winui::rect(Rect::from_min_max(
                pos2(from, y - 2.0),
                pos2(to.max(from), y + 2.0),
            ))
        };
        let track = k.text.gamma_multiply(if k.dark { 0.14 } else { 0.12 });
        p.rect_filled(bar(a, b), 2.0, track);
        let head = at(self.motion.reach);
        p.rect_filled(bar(a, head), 2.0, k.accent);
        // A light that runs along what is done, so a slow stop still looks alive.
        if head - a > 12.0 {
            let run = ((t * 0.55).fract() as f32) * (head - a + 60.0) - 60.0;
            let (l, r) = ((a + run).max(a), (a + run + 60.0).min(head));
            if r > l {
                let light = k.accent.lerp_to_gamma(Color32::WHITE, 0.55);
                p.rect_filled(bar(l, r), 2.0, light);
            }
        }
        let now = match scene {
            Scene::Working(s) => s,
            _ => Stop::Restart,
        };
        for (i, stop) in Stop::ALL.into_iter().enumerate() {
            let f = i as f32 / 3.0;
            let x = at(f);
            let point = glass::at(x, y);
            // Done once the next has begun; the one under way breathes.
            let done = (stop as usize) < now as usize;
            let here = stop == now;
            let reached = self.motion.reach + 0.004 >= f;
            if here {
                let beat = 0.5 + 0.5 * (t * 3.2).sin() as f32;
                p.circle_filled(
                    point,
                    12.0 + 3.0 * beat,
                    k.accent.gamma_multiply(0.12 + 0.10 * beat),
                );
            }
            p.circle_filled(point, 9.0, c.window);
            if reached && (done || here) {
                p.circle_filled(point, 7.0, k.accent);
            } else {
                p.circle_stroke(point, 6.0, Stroke::new(2.0, track));
            }
            if done && reached {
                let s = Stroke::new(1.6, c.window);
                p.line_segment([point + vec2(-3.0, 0.2), point + vec2(-0.8, 2.4)], s);
                p.line_segment([point + vec2(-0.8, 2.4), point + vec2(3.2, -2.2)], s);
            } else if here && reached {
                p.circle_filled(point, 2.6, c.window);
            }
            let f = body_font(11.5);
            let label = winui::ellipsize(&p, &f, stop.label(), (b - a) / 3.0 - 8.0);
            let ink = if here { k.text } else { k.muted };
            glass::text_mid(&p, f, x, y + 30.0, &label, ink);
        }
    }

    /// The switch for the automatic check, and the buttons.
    fn footer(
        &mut self,
        ui: &mut Ui,
        o: Pos2,
        scene: Scene,
        release: Option<&Release>,
        rt: &tokio::runtime::Handle,
        weekly: &mut bool,
    ) -> Outcome<bool> {
        let install = mynox_tools::update::Install::detect();
        // Update now when this copy's file is in the signed release; without it Download opens
        // the release's page (the way out after a failure too).
        let asset = release.and_then(|r| crate::update::asset_for(install, &r.version, &r.assets));
        let first = match scene {
            // i18n: button: check for updates again
            Scene::CheckFailed => Some(crate::i18n::mark("Retry")),
            Scene::Failed => Some(if asset.is_some() { "Retry" } else { "Download" }),
            // i18n: button: download and install the new version, then restart
            Scene::Newer if asset.is_some() => Some(crate::i18n::mark("Update now")),
            // i18n: button in the update window: open the page the new version is downloaded from
            Scene::Newer if !managed() => Some(crate::i18n::mark("Download")),
            _ => None,
        };
        // A way to the release's page beside Retry, when Update now didn't work.
        let page = (scene == Scene::Failed && asset.is_some()).then_some("Download");
        let working = matches!(scene, Scene::Working(_));
        // Nothing to press but Cancel: no main button.
        let waiting = working || scene == Scene::Checking;
        let close = match scene {
            // i18n: button: stop downloading the update
            Scene::Working(_) | Scene::Checking => crate::i18n::mark("Cancel"),
            // i18n: button: not now (download the update later)
            Scene::Newer if !managed() => crate::i18n::mark("Later"),
            Scene::Failed => "Later",
            _ => crate::i18n::mark("OK"),
        };
        // Being put in place: nothing can stop that, so no Cancel (nor Esc) meanwhile.
        let fixed = matches!(scene, Scene::Working(Stop::Install | Stop::Restart));
        let labels: Vec<&str> = first.into_iter().chain(page).chain([close]).collect();
        let places = button_places(ui.painter(), o.x + W - MARGIN, &labels);
        let (h, top) = if glass::on() {
            (34.0, o.y + H - 52.0)
        } else {
            (23.0, o.y + H - 40.0)
        };
        // Not beside three buttons, where its words don't fit.
        if !working && scene != Scene::Failed {
            let until = places.first().map_or(o.x + W, |p| p.0) - 12.0;
            winui::checkbox_until(
                ui,
                pos2(o.x + MARGIN, top + ((h - 13.0_f32) / 2.0).round()),
                weekly,
                // i18n: check box in the update window: look for a new version every time MyNoX starts
                "Check for updates at every start",
                true,
                Some(until),
            );
        }
        // Enter presses the main button, as in the other dialogs.
        let enter = winui::enter_pressed(ui);
        let mut pressed: Option<&str> = None;
        for (i, (label, (x, w))) in labels.iter().zip(&places).enumerate() {
            let last = i + 1 == labels.len();
            let main = i == 0;
            let enabled = !(last && fixed);
            let rc = Rect::from_min_size(pos2(*x, top), vec2(*w, h));
            if push(ui, rc, label, main && !waiting, enabled) || (main && !waiting && enter) {
                pressed.get_or_insert(label);
            }
        }
        if std::mem::take(&mut self.press) && scene == Scene::Newer && asset.is_some() {
            pressed = Some("Update now");
        }
        if fixed {
            return Outcome::Open;
        }
        match pressed {
            Some(l) if l == close => {
                if working {
                    // Cancel: the download stops, the window stays (Update now again, Later).
                    self.job = None;
                    return Outcome::Open;
                }
                Outcome::Closed
            }
            Some("Download") => {
                if let Some(r) = release {
                    crate::launch::open(&r.page);
                }
                Outcome::Done(false)
            }
            Some("Retry") if scene == Scene::CheckFailed => {
                self.slot = Some(check(rt, ui.ctx()));
                self.result = None;
                Outcome::Open
            }
            Some(_) => {
                if let (Some(r), Some(asset)) = (release, asset) {
                    self.status = None;
                    self.job = Some(Job::start(
                        rt,
                        ui.ctx(),
                        install,
                        r.assets.clone(),
                        asset,
                        News {
                            from: VERSION.to_owned(),
                            version: r.version.clone(),
                            notes: r.notes.clone(),
                        },
                    ));
                    ui.ctx().request_repaint();
                }
                Outcome::Open
            }
            None if winui::escape_pressed(ui) => Outcome::Closed,
            None => Outcome::Open,
        }
    }
}

/// Another package manager's copy: it updates there, not here.
fn managed() -> bool {
    mynox_tools::update::Install::detect() == mynox_tools::update::Install::System
}

/// Whether the system wants things to move.
fn animations() -> bool {
    #[cfg(windows)]
    return crate::win32::animations_on();
    #[cfg(not(windows))]
    true
}

// The theme's faces: MyNoX Island's own, Windows' elsewhere.
fn heading(size: f32) -> FontId {
    if glass::on() {
        glass::bold(size)
    } else {
        FontId::new(size, FontFamily::Name("segoe-semibold".into()))
    }
}

fn body_font(size: f32) -> FontId {
    if glass::on() {
        glass::display(size)
    } else {
        winui::tahoma()
    }
}

fn number(size: f32) -> FontId {
    if glass::on() {
        glass::mono(size - 3.0)
    } else {
        heading(size)
    }
}

/// "1.0.10 → 1.0.11" as two capsules and an arrow, then the day it came out.
fn version_steps(p: &Painter, x: f32, top: f32, from: &str, to: &str, date: &str, k: &Ink) {
    let f = body_font(12.0);
    let h = 22.0;
    let base = glass::mid(top, h, 12.0);
    let capsule = |x: f32, s: &str, fill: Color32, ink: Color32| {
        let w = glass::width(p, f.clone(), s) + 20.0;
        let rc = Rect::from_min_size(pos2(x, top), vec2(w, h));
        p.rect_filled(winui::rect(rc), h / 2.0, fill);
        glass::text(p, f.clone(), x + 10.0, base, s, ink);
        x + w
    };
    let x = capsule(x, from, k.text.gamma_multiply(0.09), k.muted);
    let (ax, ay) = (x + 8.0, top + h / 2.0);
    let s = Stroke::new(1.5, k.muted);
    p.line_segment([glass::at(ax, ay), glass::at(ax + 12.0, ay)], s);
    for dy in [-3.5, 3.5] {
        p.line_segment([glass::at(ax + 8.5, ay + dy), glass::at(ax + 12.0, ay)], s);
    }
    let x = capsule(ax + 20.0, to, k.accent.gamma_multiply(0.18), k.text);
    glass::text(p, f.clone(), x + 12.0, base, date, k.muted);
}

/// The release's notes in their card, `shown` (0 to 1) of the way in.
fn notes_card(ui: &mut Ui, o: Pos2, notes: &str, shown: f32, k: &Ink) {
    let dy = (1.0 - shown) * 10.0;
    let mut ui = ui.new_child(egui::UiBuilder::new().max_rect(ui.max_rect()));
    ui.multiply_opacity(shown);
    let p = ui.painter().clone();
    glass::text(
        &p,
        body_font(12.0),
        o.x + MARGIN,
        o.y + 122.0 + dy,
        crate::i18n::t("What's new:"),
        k.muted,
    );
    let rc = Rect::from_min_max(
        pos2(o.x + MARGIN, o.y + 130.0 + dy),
        pos2(o.x + W - MARGIN, o.y + 302.0 + dy),
    );
    if glass::on() {
        glass::panel(&p, rc, 14.0, k);
    } else {
        winui::field_frame(&p, winui::rect(rc), winui::FieldLook::ReadOnly);
    }
    // Longer than the card: it scrolls (issue #5).
    winui::scroll_text(
        &mut ui,
        egui::Id::unique("update-notes"),
        if glass::on() {
            // Whole lines: ten of them.
            rc.shrink2(vec2(8.0, 7.5))
        } else {
            rc
        },
        notes,
        k.text,
        15.0,
        true,
    );
}

/// Where the buttons go: (x, width) each, the row ending at `right`, as wide as their labels.
fn button_places(p: &Painter, right: f32, labels: &[&str]) -> Vec<(f32, f32)> {
    if !glass::on() {
        let row: Vec<(&str, f32)> = labels.iter().map(|l| (*l, 80.0)).collect();
        return winui::buttons_to_right(p, right, 9.0, &row, 150.0);
    }
    let mut x = right + 10.0;
    let mut out: Vec<(f32, f32)> = labels
        .iter()
        .rev()
        .map(|l| {
            let w = (glass::width(p, glass::display(13.0), crate::i18n::t(l)) + 40.0)
                .clamp(92.0, 170.0)
                .ceil();
            x -= w + 10.0;
            (x, w)
        })
        .collect();
    out.reverse();
    out
}

/// One of the window's buttons, in the theme's look.
fn push(ui: &mut Ui, rc: Rect, label: &str, main: bool, enabled: bool) -> bool {
    if glass::on() {
        let kind = if main {
            glass::Kind::Primary
        } else {
            glass::Kind::Glass
        };
        let id = ("update", label.to_owned());
        return glass::button(ui, rc, crate::i18n::t(label), id, kind, enabled).clicked()
            && enabled;
    }
    let kind = match (enabled, main) {
        (false, _) => ButtonKind::Disabled,
        (true, true) => ButtonKind::Default,
        (true, false) => ButtonKind::Normal,
    };
    winui::button(ui, winui::rect(rc), label, kind, false, None).clicked()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The bytes come in steps; what is drawn between two of them moves on every frame, never
    /// backwards nor past where it should be, and it comes to rest.
    #[test]
    fn progress_glides_between_the_steps_it_comes_in() {
        let mut m = Motion::default();
        let work = Scene::Working(Stop::Download);
        let (mut now, mut was, mut moved, mut frames) = (0.0, 0.0f32, 0, 0);
        for step in 1..=5u8 {
            let target = f32::from(step) / 5.0;
            for _ in 0..9 {
                m.step(now, work, false, target, false);
                assert!(m.ring >= was && m.ring <= target, "{} {target}", m.ring);
                moved += usize::from(m.ring > was);
                frames += 1;
                was = m.ring;
                now += 1.0 / 60.0;
            }
        }
        assert!(moved + 1 >= frames, "{moved} of {frames} frames moved");
        let mut n = 0;
        while m.step(now, work, false, 1.0, false) {
            now += 1.0 / 60.0;
            n += 1;
            assert!(n < 300, "never comes to rest");
        }
        assert_eq!(m.ring, 1.0);
    }

    /// The same way at any frame rate.
    #[test]
    fn easing_does_not_depend_on_the_frame_rate() {
        let run = |fps: u32| (0..fps / 5).fold(0.0, |v, _| ease(v, 1.0, 1.0 / fps as f32, 5.0));
        assert!((run(30) - run(120)).abs() < 0.01);
    }

    /// With the system's animations off everything is where it belongs at once.
    #[test]
    fn without_animations_nothing_moves() {
        let mut m = Motion::default();
        assert!(!m.step(0.0, Scene::Newer, true, 0.0, true));
        assert_eq!((m.side, m.fresh, m.rail), (1.0, 1.0, 0.0));
        let half = Scene::Working(Stop::Download);
        assert!(!m.step(0.1, half, false, 0.5, true));
        assert_eq!((m.side, m.ring, m.rail), (0.0, 0.5, 1.0));
    }

    /// The rail only goes forward from stop to stop, and is full at the restart.
    #[test]
    fn the_rail_goes_on_from_stop_to_stop() {
        let mut last = -1.0;
        for (stop, downloaded) in [
            (Stop::Download, 0.0),
            (Stop::Download, 1.0),
            (Stop::Verify, 1.0),
            (Stop::Install, 1.0),
            (Stop::Restart, 1.0),
        ] {
            let r = stop.reach(downloaded);
            assert!(r > last, "{stop:?}");
            last = r;
        }
        assert_eq!(last, 1.0);
    }

    /// The speed is an even one, and a resumed file's first bytes are not counted as fast.
    #[test]
    fn the_speed_is_measured_from_what_arrives() {
        let mut m = Motion {
            mark: (0.0, 0),
            ..Motion::default()
        };
        m.measure(0.1, 50_000_000);
        assert_eq!(m.speed, 0.0);
        for i in 1..=20u32 {
            m.measure(
                0.1 + 0.15 * f64::from(i),
                50_000_000 + 150_000 * u64::from(i),
            );
        }
        assert!((m.speed - 1_000_000.0).abs() < 50_000.0, "{}", m.speed);
    }
}
