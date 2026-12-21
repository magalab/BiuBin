use crate::{graphql, state::AppState};
use axum::Router;
use axum::middleware as axum_middleware;
use axum::routing::{any, delete, get, patch, post, put};

pub(crate) fn router(state: AppState) -> Router {
    let body_limit = state.config.http_body_limit;
    Router::new()
        .route("/", get(control::index))
        .route("/assets/{*path}", get(control::web_asset))
        .route("/healthz", get(control::healthz))
        .route("/readyz", get(control::readyz))
        .route("/api/v1/info", get(control::info_api))
        .route("/api/v1/capabilities", get(control::capabilities_api))
        .route("/api/v1/events", get(control::events_api))
        .route("/openapi", get(openapi::ui))
        .route("/openapi.json", get(openapi::document))
        .route(
            "/graphql",
            get(graphql::graphql_handler).post(graphql::graphql_handler),
        )
        .route("/graphql/ws", get(graphql::graphql_ws_handler))
        // HTTPBin-compatible fixture routes use the root namespace.
        // Axum's `get(...)` router also accepts HEAD and removes the response body.
        .route("/get", get(fixtures::http_anything_root))
        .route("/post", post(fixtures::http_anything_root))
        .route("/put", put(fixtures::http_anything_root))
        .route("/patch", patch(fixtures::http_anything_root))
        .route("/delete", delete(fixtures::http_anything_root))
        .route("/anything", any(fixtures::http_anything_root))
        .route("/anything/", any(fixtures::http_anything_root))
        .route("/anything/{*path}", any(fixtures::http_anything_path))
        .route("/status/{code}", any(fixtures::http_status))
        .route("/delay/{seconds}", get(fixtures::http_delay))
        .route("/redirect/{count}", get(fixtures::http_redirect))
        .route("/bytes/{count}", get(fixtures::http_bytes))
        .route("/stream-bytes/{count}", get(fixtures::http_stream_bytes))
        .route("/gzip", get(fixtures::http_gzip))
        .route("/deflate", get(fixtures::http_deflate))
        .route(
            "/basic-auth/{user}/{password}",
            get(fixtures::http_basic_auth),
        )
        .route("/headers", get(fixtures::http_headers))
        .route("/user-agent", get(fixtures::http_user_agent))
        .route("/ip", get(fixtures::http_ip))
        .route("/image", get(fixtures::http_image_default))
        .route("/image/{format}", get(fixtures::http_image_format))
        .route("/video", get(fixtures::http_video_default))
        .route("/video/{format}", get(fixtures::http_video_format))
        .route("/audio", get(fixtures::http_audio_default))
        .route("/audio/{format}", get(fixtures::http_audio_format))
        .route("/response-headers", get(fixtures::http_response_headers))
        .route("/cookies", get(fixtures::http_cookies))
        .route(
            "/cookies/set/{name}/{value}",
            get(fixtures::http_cookies_set),
        )
        .route("/cookies/delete/{name}", get(fixtures::http_cookies_delete))
        .route("/cache", get(fixtures::http_cache))
        .route("/cache/{seconds}", get(fixtures::http_cache_with_max_age))
        .route("/etag/{value}", get(fixtures::http_etag))
        .route("/redirect-to", get(fixtures::http_redirect_to))
        .route("/json", get(fixtures::http_json))
        .route("/html", get(fixtures::http_html))
        .route("/xml", get(fixtures::http_xml))
        .route("/encoding/utf8", get(fixtures::http_utf8))
        .route("/range/{count}", get(fixtures::http_range))
        .route("/drip", get(fixtures::http_drip))
        .route("/unstable", get(fixtures::http_unstable))
        .route("/bearer", get(fixtures::http_bearer))
        .route("/ws/echo", get(websocket::ws_echo))
        .route("/ws/room/{name}", get(websocket::ws_room))
        .route("/ws/ticker", get(websocket::ws_ticker))
        .route("/ws/close", get(websocket::ws_close))
        .route("/sse/events", get(sse::sse_events))
        .route("/sse/ticker", get(sse::sse_ticker))
        .route("/api/v1/events/stream", get(sse::events_stream))
        .layer(axum::extract::DefaultBodyLimit::max(body_limit))
        .layer(axum_middleware::from_fn_with_state(
            state.clone(),
            middleware::request_id_middleware,
        ))
        .with_state(state)
}

mod control;
mod fixtures;
pub(crate) mod middleware;
mod openapi;
pub(crate) mod response;
mod sse;
mod websocket;

#[cfg(test)]
mod tests;
