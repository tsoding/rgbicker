'use strict';

let app = document.getElementById("app");
let ctx = app.getContext("2d");
let wasm = null;
let iota = 0;

function cstrlen(mem, ptr) {
    let len = 0;
    while (mem[ptr] != 0) {
        len++;
        ptr++;
    }
    return len;
}

function cstr_by_ptr(mem_buffer, ptr) {
    const mem = new Uint8Array(mem_buffer);
    const len = cstrlen(mem, ptr);
    const bytes = new Uint8Array(mem_buffer, ptr, len);
    return new TextDecoder().decode(bytes);
}

function color_hex(color) {
    const r = ((color>>(0*8))&0xFF).toString(16).padStart(2, '0');
    const g = ((color>>(1*8))&0xFF).toString(16).padStart(2, '0');
    const b = ((color>>(2*8))&0xFF).toString(16).padStart(2, '0');
    const a = ((color>>(3*8))&0xFF).toString(16).padStart(2, '0');
    return "#"+r+g+b+a;
}

function platform_fill_rect(x, y, w, h, color) {
    ctx.fillStyle = color_hex(color); 
    ctx.fillRect(x, y, w, h);
}

function platform_fill_rect_gradient(x, y, w, h, color_top, color_bottom) {
    // https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/createLinearGradient
    const gradient = ctx.createLinearGradient(x + w/2, y, x + w/2, y + h);
    gradient.addColorStop(0.0, color_hex(color_top));
    gradient.addColorStop(1.0, color_hex(color_bottom));
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, w, h);
}

function platform_fill_rounded_rect(x, y, w, h, r, color) {
    ctx.fillStyle = color_hex(color);
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, [r]);
    ctx.fill();
}

function platform_fill_circle(x, y, radius, color) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2*Math.PI);
    ctx.fillStyle = color_hex(color);
    ctx.fill();
}

function platform_stroke_rect(x, y, w, h, color) {
    ctx.strokeStyle = color_hex(color); 
    ctx.strokeRect(x, y, w, h);
}

function platform_text_width(text_ptr, size) {
    const buffer = wasm.instance.exports.memory.buffer;
    const text = cstr_by_ptr(buffer, text_ptr);
    ctx.font = size+"px Iosevka";
    return ctx.measureText(text).width;
}

function platform_fill_text(x, y, text_ptr, size, color) {
    const buffer = wasm.instance.exports.memory.buffer;
    const text = cstr_by_ptr(buffer, text_ptr);
    ctx.fillStyle = color_hex(color);
    ctx.font = size+"px Iosevka";
    ctx.fillText(text, x, y);
}

function platform_copy_text_to_clipboard(text_ptr) {
    const buffer = wasm.instance.exports.memory.buffer;
    const text = cstr_by_ptr(buffer, text_ptr);

    if (navigator.clipboard) {
        navigator.clipboard.writeText(text);
    }
}

function platform_panic(file_path_ptr, line, message_ptr) {
    const buffer = wasm.instance.exports.memory.buffer;
    const file_path = cstr_by_ptr(buffer, file_path_ptr);
    const message = cstr_by_ptr(buffer, message_ptr);
    console.error(file_path+":"+line+": "+message);
    // TODO: WASM platform_panic() does not halt the game
}

function platform_log(message_ptr) {
    const buffer = wasm.instance.exports.memory.buffer;
    const message = cstr_by_ptr(buffer, message_ptr);
    console.log(message);
}

let prev = null;
function loop(timestamp) {
    if (prev !== null) {
        wasm.instance.exports.game_update((timestamp - prev)*0.001);
    }
    prev = timestamp;
    window.requestAnimationFrame(loop);
}

function mod(a, b) { return (a%b + b)%b }

function fmodf(x, y) { return x%y; }

WebAssembly.instantiateStreaming(fetch('game.wasm'), {
    env: {
        platform_fill_rect,
        platform_fill_rect_gradient,
        platform_fill_rounded_rect,
        platform_stroke_rect,
        platform_fill_circle,
        platform_fill_text,
        platform_panic,
        platform_log,
        platform_text_width,
        platform_copy_text_to_clipboard,
        fmodf,
    }
}).then((w) => {
    wasm = w;

    wasm.instance.exports.game_init(app.width, app.height);

    app.addEventListener('wheel', (e) => {
        wasm.instance.exports.game_wheel(e.wheelDelta);
    });

    app.addEventListener('mousedown', (e) => {
        wasm.instance.exports.game_mouse_pressed();
    })

    app.addEventListener('mouseup', (e) => {
        wasm.instance.exports.game_mouse_released();
    })

    app.addEventListener('mousemove', (e) => {
        const x = Math.floor(e.offsetX/app.clientWidth*app.width);
        const y = Math.floor(e.offsetY/app.clientHeight*app.height);
        wasm.instance.exports.game_mouse_move(x, y);
    });

    document.addEventListener('keydown', (e) => {
        if (e.code == 'ShiftLeft') {
            wasm.instance.exports.game_keydown(0);
        }
    });

    document.addEventListener('keyup', (e) => {
        if (e.code == 'ShiftLeft') {
            wasm.instance.exports.game_keyup(0);
        }
    });

    app.addEventListener("touchstart", (e) => {
        const rect = app.getBoundingClientRect();
        const x = Math.floor((e.targetTouches[0].clientX - rect.left)/app.clientWidth*app.width);
        const y = Math.floor((e.targetTouches[0].clientY - rect.top)/app.clientHeight*app.height);
        wasm.instance.exports.game_mouse_move(x, y);
        wasm.instance.exports.game_mouse_pressed();
    }, false);
    app.addEventListener('touchmove', (e) => {
        const rect = app.getBoundingClientRect();
        const x = Math.floor((e.targetTouches[0].clientX - rect.left)/app.clientWidth*app.width);
        const y = Math.floor((e.targetTouches[0].clientY - rect.top)/app.clientHeight*app.height);
        wasm.instance.exports.game_mouse_move(x, y);
    }, false);
    app.addEventListener('touchend', (e) => {
        wasm.instance.exports.game_mouse_released();
    }, false);

    const buffer = wasm.instance.exports.memory.buffer;

    window.requestAnimationFrame(loop);
});
