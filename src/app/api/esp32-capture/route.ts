import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams;
    const ip = searchParams.get('ip');

    if (!ip) {
        return NextResponse.json({ error: 'IP address required' }, { status: 400 });
    }

    try {
        // Fetch frame from ESP32-CAM /capture endpoint
        const captureUrl = `http://${ip}/capture`;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);

        const response = await fetch(captureUrl, {
            signal: controller.signal,
            cache: 'no-store',
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
            return NextResponse.json(
                { error: 'Failed to fetch frame from ESP32' },
                { status: response.status }
            );
        }

        const imageBuffer = await response.arrayBuffer();

        // Return the image with proper headers
        return new NextResponse(imageBuffer, {
            status: 200,
            headers: {
                'Content-Type': 'image/jpeg',
                'Cache-Control': 'no-cache, no-store, must-revalidate',
                'Access-Control-Allow-Origin': '*',
            },
        });
    } catch (error) {
        console.error('ESP32 capture proxy error:', error);
        return NextResponse.json(
            { error: 'Failed to connect to ESP32' },
            { status: 500 }
        );
    }
}

export const dynamic = 'force-dynamic';
