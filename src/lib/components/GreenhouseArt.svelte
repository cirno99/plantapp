<script lang="ts">
	interface Props {
		level: number;
		class?: string;
		showGround?: boolean;
	}
	let { level = 0, class: className = '', showGround = true }: Props = $props();
</script>

<svg viewBox="0 0 360 220" class={className} style="width:100%;height:auto;display:block" role="img" aria-label={`温室等级 ${level}`}>
	<defs>
		<linearGradient id="gh-glass" x1="0" y1="0" x2="1" y2="1">
			<stop offset="0%" stop-color="#e8f5f7" stop-opacity="0.85" />
			<stop offset="100%" stop-color="#b9dce4" stop-opacity="0.58" />
		</linearGradient>
		<linearGradient id="gh-sun" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0%" stop-color="#fbe3a3" stop-opacity="0.75" />
			<stop offset="100%" stop-color="#fbe3a3" stop-opacity="0" />
		</linearGradient>
	</defs>

	{#if showGround}
		<ellipse cx="180" cy="202" rx="160" ry="15" fill="#8fb97a" opacity="0.35" />
		<path d="M18 202c40-16 92-20 162-20s122 4 162 20Z" fill="#a9cd93" opacity="0.55" />
	{/if}

	<!-- 太阳与光线 -->
	<g>
		<circle cx="298" cy="46" r="22" fill="#fae3a3" />
		<circle cx="298" cy="46" r="15" fill="#f5cf6b" />
		<g stroke="#eeb944" stroke-width="3" stroke-linecap="round" opacity="0.8">
			<path d="M298 12v7M298 73v7M264 46h7M325 46h7M274 22l5 5M317 65l5 5M322 22l-5 5M279 65l-5 5" />
		</g>
		<path d="M250 0h110v120L190 220H80Z" fill="url(#gh-sun)" opacity="0.5" />
	</g>

	{#if level === 0}
		<!-- 露天花圃：木栅栏 + 花苗 -->
		<g>
			<rect x="48" y="126" width="264" height="66" rx="14" fill="#b78f63" opacity="0.85" />
			<rect x="48" y="130" width="264" height="14" rx="7" fill="#c9a479" />
			<path d="M70 196v-38M104 196v-38M138 196v-38M172 196v-38M206 196v-38M240 196v-38M274 196v-38M302 196v-38" stroke="#8a6540" stroke-width="7" stroke-linecap="round" opacity="0.75" />
			<path d="M60 160h240" stroke="#d8b98c" stroke-width="6" stroke-linecap="round" opacity="0.8" />
			<g>
				<path d="M96 176c0-22 4-34 8-42" stroke="#5e8c50" stroke-width="4" stroke-linecap="round" fill="none" />
				<ellipse cx="92" cy="146" rx="12" ry="7" transform="rotate(-32 92 146)" fill="#7da76b" />
				<ellipse cx="110" cy="152" rx="12" ry="7" transform="rotate(28 110 152)" fill="#93b883" />
				<circle cx="104" cy="130" r="10" fill="#e38b97" />
				<circle cx="104" cy="130" r="4" fill="#f5cf6b" />
				<path d="M180 176c0-24 2-38 6-46" stroke="#5e8c50" stroke-width="4" stroke-linecap="round" fill="none" />
				<ellipse cx="176" cy="146" rx="14" ry="7" transform="rotate(-28 176 146)" fill="#7da76b" />
				<ellipse cx="194" cy="152" rx="13" ry="7" transform="rotate(26 194 152)" fill="#98be88" />
				<circle cx="188" cy="128" r="11" fill="#f5cf6b" />
				<circle cx="188" cy="128" r="5" fill="#8a6540" />
				<path d="M258 176c0-18 3-30 6-36" stroke="#5e8c50" stroke-width="4" stroke-linecap="round" fill="none" />
				<ellipse cx="254" cy="152" rx="11" ry="6" transform="rotate(-34 254 152)" fill="#7da76b" />
				<ellipse cx="270" cy="156" rx="11" ry="6" transform="rotate(28 270 156)" fill="#93b883" />
				<circle cx="266" cy="136" r="9" fill="#b7a1d6" />
			</g>
			<path d="M72 196h200" stroke="#7d5a3a" stroke-width="8" stroke-linecap="round" />
		</g>
	{:else}
		<!-- 温室主体 -->
		<g>
			<!-- 基座 -->
			<path d="M72 198V140h216v58Z" fill="#f4f0e4" stroke="#c2bba7" stroke-width="2" />
			<rect x="64" y="132" width="232" height="14" rx="6" fill="#e6dfce" stroke="#c2bba7" stroke-width="1.6" />
			<!-- 屋顶框架 -->
			<path d="M72 132L180 52l108 80Z" fill="url(#gh-glass)" stroke="#b9b2a0" stroke-width="3" stroke-linejoin="round" />
			<!-- 墙面玻璃 -->
			<rect x="78" y="142" width="204" height="50" fill="url(#gh-glass)" />
			<!-- 窗框网格 -->
			<g stroke="#c7c0ad" stroke-width="3" fill="none">
				<path d="M180 60v138M78 142h204M78 167h204M120 132V198M240 132V198" />
				<path d="M180 60L78 132M180 60l102 72" stroke-width="2.4" opacity="0.7" />
			</g>
			<!-- 门 -->
			<rect x="162" y="150" width="36" height="48" rx="4" fill="#dff0f2" fill-opacity="0.55" stroke="#a9c4c7" stroke-width="2.4" />
			<circle cx="190" cy="174" r="2.6" fill="#8a6540" />
			<!-- 玻璃高光 -->
			<path d="M92 146l22-6v42l-22 6Z" fill="#ffffff" opacity="0.34" />
			<path d="M250 148l18-4v38l-18 5Z" fill="#ffffff" opacity="0.25" />
			<!-- 室内植物 -->
			<g>
				<path d="M104 190c0-16 2-26 5-32" stroke="#5e8c50" stroke-width="3.4" fill="none" stroke-linecap="round" />
				<ellipse cx="100" cy="168" rx="10" ry="6" transform="rotate(-28 100 168)" fill="#7da76b" />
				<ellipse cx="114" cy="172" rx="10" ry="6" transform="rotate(24 114 172)" fill="#93b883" />
				<circle cx="109" cy="154" r="8" fill="#e38b97" />
				<circle cx="109" cy="154" r="3.2" fill="#f5cf6b" />
				<path d="M136 190c0-12 2-22 4-28" stroke="#5e8c50" stroke-width="3.2" fill="none" stroke-linecap="round" />
				<circle cx="140" cy="158" r="8" fill="#f5cf6b" />
				<path d="M222 190c0-14 2-24 5-30" stroke="#5e8c50" stroke-width="3.2" fill="none" stroke-linecap="round" />
				<ellipse cx="218" cy="168" rx="10" ry="6" transform="rotate(-30 218 168)" fill="#7da76b" />
				<ellipse cx="231" cy="173" rx="10" ry="6" transform="rotate(26 231 173)" fill="#98be88" />
				<circle cx="226" cy="156" r="8.5" fill="#b7a1d6" />
				<path d="M244 190c0-10 2-18 4-22" stroke="#5e8c50" stroke-width="3" fill="none" stroke-linecap="round" />
				<circle cx="248" cy="164" r="7" fill="#e38b97" />
			</g>
			<!-- 等级细节 -->
			{#if level === 1}
				<path d="M64 132L180 52l116 80" fill="none" stroke="#b98c5c" stroke-width="5" stroke-linejoin="round" opacity="0.75" />
				<path d="M92 198h40l-4-28H88Z" fill="#8a6540" opacity="0.8" />
				<ellipse cx="110" cy="170" rx="18" ry="5" fill="#6d4e31" opacity="0.8" />
				<path d="M286 198v-28h14v28Z" fill="#93b8c4" />
				<ellipse cx="293" cy="170" rx="9" ry="4" fill="#b7d3dc" />
				<path d="M90 136c30-10 60-14 90-16" stroke="#ffffff" stroke-width="2" opacity="0.4" fill="none" />
			{:else if level === 2}
				<path d="M180 52v80M120 132l50-42M240 132l-50-42" stroke="#ffffff" stroke-width="2" opacity="0.45" fill="none" />
				<circle cx="180" cy="52" r="6" fill="#e6dfce" stroke="#b9b2a0" stroke-width="2" />
				<path d="M60 170c-8 0-12 6-12 12s5 10 12 10h14v-22Z" fill="#93b8c4" opacity="0.85" />
				<ellipse cx="62" cy="170" rx="14" ry="4" fill="#b7d3dc" />
				<g fill="#ffffff" opacity="0.5">
					<path d="M104 150l14-4v14l-14 4Z" />
					<path d="M202 148l16-4v14l-16 4Z" />
				</g>
				<path d="M246 146l16-4v12l-16 4Z" fill="#ffffff" opacity="0.4" />
			{:else if level === 3}
				<!-- 智能温室：太阳能板、传感器、灯光 -->
				<path d="M96 118l38-24 6 10-38 24Z" fill="#5d7f9a" stroke="#44627a" stroke-width="2" />
				<path d="M102 120l30-18M110 124l30-18" stroke="#a9cfe3" stroke-width="1.6" opacity="0.8" />
				<circle cx="180" cy="52" r="7" fill="#e6dfce" stroke="#8fa3ad" stroke-width="2" />
				<path d="M180 45V32" stroke="#8fa3ad" stroke-width="2.4" stroke-linecap="round" />
				<circle cx="180" cy="30" r="4" fill="#e38b97" class="sensor-dot" />
				<path d="M40 132h24v8H40Z" fill="#5d7f9a" />
				<path d="M44 140v10M52 140v14M60 140v10" stroke="#5d7f9a" stroke-width="2" stroke-linecap="round" />
				<g fill="#fae3a3">
					<circle cx="122" cy="166" r="4.5" />
					<circle cx="238" cy="162" r="4.5" />
					<circle cx="180" cy="120" r="4.5" />
				</g>
				<g fill="#fff3c4" opacity="0.75">
					<circle cx="122" cy="166" r="10" />
					<circle cx="238" cy="162" r="10" />
					<circle cx="180" cy="120" r="10" />
				</g>
				<path d="M78 142h204" stroke="#f5cf6b" stroke-width="2" opacity="0.7" />
			{/if}
		</g>
	{/if}
</svg>

<style>
	.sensor-dot {
		animation: breathe 2.4s ease-in-out infinite;
		transform-origin: 180px 30px;
	}
</style>
